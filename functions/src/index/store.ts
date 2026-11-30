// Where the nightly index lives: billIndex/{id} = { builtAt, count, chunks } and billIndex/{id}/chunks/{builtAt}-{n} = { bills }.
// Server-only: no Firestore rule matches billIndex, so clients can neither read nor write it.
// Firestore limits (docs checked 2026-11-30): a document is at most 1 MiB, a batched write at most 500 operations.
// Chunks are named for the build that wrote them, so a build that fails or is still running never touches the chunks
// the live meta document names. Chunks stay under 600 KB and are written one document at a time, so no write request comes near a size limit.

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
  /** The ids of the documents directly in a collection. */
  listIds(collectionPath: string): Promise<string[]>;
}

export const firestoreDocs = (db: Firestore): DocStore => ({
  get: async (path) => (await db.doc(path).get()).data(),
  set: async (path, value) => void (await db.doc(path).set(value)),
  delete: async (path) => void (await db.doc(path).delete()),
  listIds: async (collectionPath) => (await db.collection(collectionPath).listDocuments()).map((ref) => ref.id),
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
  const chunksPath = (id: string) => `billIndex/${id}/chunks`;
  const chunkName = (builtAt: number, n: number) => `${builtAt}-${n}`;
  const readMeta = async (id: string): Promise<Meta | null> => {
    const meta = await docs.get(metaPath(id));
    if (meta === undefined) return null;
    if (!isMeta(meta)) {
      // Fails open: a fresh valid index is the repair. The half rule has nothing to compare with until then.
      warn("The index meta document is not valid", { id });
      return null;
    }
    return { builtAt: meta.builtAt, count: meta.count, chunks: meta.chunks };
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
        const chunk = await docs.get(`${chunksPath(id)}/${chunkName(meta.builtAt, n)}`);
        if (!chunk || !Array.isArray(chunk.bills)) return null;
        bills.push(...(chunk.bills as IndexedBill[]));
      }
      return bills.length === meta.count ? { builtAt: meta.builtAt, bills } : null;
    },

    // New chunks (under this build's name), then the meta document, then every chunk of any other build.
    async write(id, bills, builtAt) {
      const chunks = chunkBills(bills);
      for (const [n, chunk] of chunks.entries()) await docs.set(`${chunksPath(id)}/${chunkName(builtAt, n)}`, { bills: chunk });
      await docs.set(metaPath(id), { builtAt, count: bills.length, chunks: chunks.length });
      try {
        for (const name of await docs.listIds(chunksPath(id))) {
          if (name.startsWith(`${builtAt}-`)) continue;
          try {
            await docs.delete(`${chunksPath(id)}/${name}`);
          } catch (error) {
            warn("Could not remove an old index chunk", { id, chunk: name, failure: error instanceof Error ? error.name : "error" });
          }
        }
      } catch (error) {
        // The new index is complete and live; leftover chunks are only wasted space.
        warn("Could not list old index chunks", { id, failure: error instanceof Error ? error.name : "error" });
      }
    },
  };
}
