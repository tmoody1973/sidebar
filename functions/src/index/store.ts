// Where the nightly index lives: billIndex/{id} = { builtAt, count, chunks } and billIndex/{id}/chunks/{n} = { bills }.
// Server-only: no Firestore rule matches billIndex, so clients can neither read nor write it.
// Firestore limits (docs checked 2026-11-30): a document is at most 1 MiB, a batched write at most 500 operations.
// Chunks stay under 600 KB and are written one document at a time, so no write request comes near a size limit.

import { warn } from "firebase-functions/logger";
import type { Firestore } from "firebase-admin/firestore";
import type { IndexedBill } from "./types";

export interface IndexStore {
  read(id: string): Promise<{ builtAt: number; bills: IndexedBill[] } | null>;
  write(id: string, bills: IndexedBill[], builtAt: number): Promise<void>;
  count(id: string): Promise<number | null>;
}

/** The three document operations the store needs; tests fake it, `firestoreDocs` backs it with Firestore. */
export interface DocStore {
  get(path: string): Promise<Record<string, unknown> | undefined>;
  set(path: string, value: Record<string, unknown>): Promise<void>;
  delete(path: string): Promise<void>;
}

export const firestoreDocs = (db: Firestore): DocStore => ({
  get: async (path) => (await db.doc(path).get()).data(),
  set: async (path, value) => void (await db.doc(path).set(value)),
  delete: async (path) => void (await db.doc(path).delete()),
});

export const MAX_CHUNK_BYTES = 600_000;
const WRAPPER = Buffer.byteLength('{"bills":[]}');

interface Meta { builtAt: number; count: number; chunks: number }
const isMeta = (v: Record<string, unknown> | undefined): v is Record<string, unknown> & Meta =>
  !!v && Number.isInteger(v.builtAt) && Number.isInteger(v.count) && Number.isInteger(v.chunks) && (v.chunks as number) >= 0;

/** Consecutive bills grouped so each chunk's JSON stays within MAX_CHUNK_BYTES (a bill is never split). */
export function chunkBills(bills: readonly IndexedBill[]): IndexedBill[][] {
  const chunks: IndexedBill[][] = [];
  let current: IndexedBill[] = [];
  let size = WRAPPER;
  for (const bill of bills) {
    const bytes = Buffer.byteLength(JSON.stringify(bill)) + 1;
    if (current.length > 0 && size + bytes > MAX_CHUNK_BYTES) {
      chunks.push(current);
      current = [];
      size = WRAPPER;
    }
    current.push(bill);
    size += bytes;
  }
  if (current.length > 0) chunks.push(current);
  return chunks;
}

export function createIndexStore(docs: DocStore): IndexStore {
  const metaPath = (id: string) => `billIndex/${id}`;
  const chunkPath = (id: string, n: number) => `billIndex/${id}/chunks/${n}`;
  const readMeta = async (id: string): Promise<Meta | null> => {
    const meta = await docs.get(metaPath(id));
    return isMeta(meta) ? { builtAt: meta.builtAt, count: meta.count, chunks: meta.chunks } : null;
  };

  return {
    async count(id) {
      return (await readMeta(id))?.count ?? null;
    },

    // A half-written or damaged index reads as null, never as a partial list.
    async read(id) {
      const meta = await readMeta(id);
      if (!meta) return null;
      const bills: IndexedBill[] = [];
      for (let n = 0; n < meta.chunks; n++) {
        const chunk = await docs.get(chunkPath(id, n));
        if (!chunk || !Array.isArray(chunk.bills)) return null;
        bills.push(...(chunk.bills as IndexedBill[]));
      }
      return bills.length === meta.count ? { builtAt: meta.builtAt, bills } : null;
    },

    // Chunks first, the meta document last, old leftover chunks last of all.
    async write(id, bills, builtAt) {
      const previous = await readMeta(id);
      const chunks = chunkBills(bills);
      for (const [n, chunk] of chunks.entries()) await docs.set(chunkPath(id, n), { bills: chunk });
      await docs.set(metaPath(id), { builtAt, count: bills.length, chunks: chunks.length });
      for (let n = chunks.length; n < (previous?.chunks ?? 0); n++) {
        try {
          await docs.delete(chunkPath(id, n));
        } catch (error) {
          // The new index is complete and live; a leftover chunk is only wasted space.
          warn("Could not remove an old index chunk", { id, chunk: n, failure: error instanceof Error ? error.name : "error" });
        }
      }
    },
  };
}
