// Topic watches on the server. users/{uid}/topicWatches/{watchId} and its matches/{billId} are written here only (firestore.rules
// refuses every client create). The Firestore store at the bottom is the one place that touches the database.

import type { Firestore } from "firebase-admin/firestore";
import type { WatchPlace, WatchWhere } from "@sidebar/core";

export const MAX_WATCHES = 10;
export const MAX_UNDISMISSED_MATCHES = 10;
export const CREATE_MATCHES_PER_PLACE = 5;

export interface NewWatch {
  keywords: string[];
  where: WatchWhere;
  from: "typed" | "article";
  paused: boolean;
  createdAt: Date;
  lastRunAt: Date;
  skipped: WatchPlace[];
}
export interface NewMatch { billId: string; title: string; foundAt: Date }
export type StoredWatch = NewWatch;

/** matches() is read per watch, inside the check's own concurrency, so one unreadable watch fails alone. */
export interface WatchListing {
  path: string;
  watch: StoredWatch;
  matches(): Promise<{ matchIds: Set<string>; undismissed: number }>;
}

export interface WatchStore {
  count(uid: string): Promise<number>;
  /** The id of this account's watch with the same words and place, or null. */
  findSame(uid: string, keywords: readonly string[], where: WatchWhere): Promise<string | null>;
  create(uid: string, watch: NewWatch, matches: NewMatch[]): Promise<string>;
  /** Every watch of every account. */
  listAll(): AsyncIterable<WatchListing>;
  /** Records the run on the watch, then adds the matches. False when the watch was deleted meanwhile (nothing is written). */
  finishRun(path: string, run: { at: Date; skipped: WatchPlace[] }, add: NewMatch[]): Promise<boolean>;
}

const sameWords = (a: readonly string[], b: readonly string[]) => {
  const key = (k: readonly string[]) => k.map((w) => w.toLowerCase()).sort().join("\n");
  return key(a) === key(b);
};
const NOT_FOUND = 5; // gRPC status of an update to a missing document

export function firestoreWatchStore(db: Firestore): WatchStore {
  const watches = (uid: string) => db.collection(`users/${uid}/topicWatches`);
  return {
    count: async (uid) => (await watches(uid).count().get()).data().count,
    findSame: async (uid, keywords, where) => {
      const all = await watches(uid).get();
      const hit = all.docs.find((d) => d.get("where") === where && sameWords(d.get("keywords") as string[], keywords));
      return hit?.id ?? null;
    },
    create: async (uid, watch, matches) => {
      const ref = watches(uid).doc();
      const batch = db.batch();
      batch.set(ref, watch);
      for (const m of matches) batch.set(ref.collection("matches").doc(m.billId), { ...m, dismissed: false });
      await batch.commit();
      return ref.id;
    },
    async *listAll() {
      // No filter: a collection-group query with a filter would need an index, and every watch is read anyway.
      for await (const snap of db.collectionGroup("topicWatches").stream() as AsyncIterable<FirebaseFirestore.QueryDocumentSnapshot>) {
        yield {
          path: snap.ref.path,
          watch: snap.data() as unknown as StoredWatch,
          matches: async () => {
            const found = await snap.ref.collection("matches").select("dismissed").get();
            return { matchIds: new Set(found.docs.map((m) => m.id)), undismissed: found.docs.filter((m) => m.get("dismissed") !== true).length };
          },
        };
      }
    },
    finishRun: async (path, run, add) => {
      const ref = db.doc(path);
      try {
        await ref.update({ lastRunAt: run.at, skipped: run.skipped }, { exists: true });
      } catch (failure) {
        if ((failure as { code?: number }).code === NOT_FOUND) return false;
        throw failure;
      }
      if (add.length > 0) {
        const batch = db.batch();
        for (const m of add) batch.set(ref.collection("matches").doc(m.billId), { ...m, dismissed: false });
        await batch.commit();
      }
      return true;
    },
  };
}
