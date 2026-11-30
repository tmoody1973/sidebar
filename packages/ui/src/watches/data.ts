// Topic watches in Firestore: users/{uid}/topicWatches/{watchId} and its matches/{billId}. Only the createWatch function and the
// nightly check write them (firestore.rules refuses client creates); the reader's own page reads, pauses, dismisses and deletes.
// Every request writes its ledger row first (rule 5).

import type { Ledger, WatchPlace, WatchWhere } from "@sidebar/core";
import { collection, doc, getDocs, updateDoc, writeBatch, type Firestore, type QueryDocumentSnapshot } from "firebase/firestore";
import type { Watch, WatchMatch } from "./format";

const watchPath = (uid: string, id: string) => `users/${uid}/topicWatches/${id}`;
const matchesPath = (uid: string, id: string) => `${watchPath(uid, id)}/matches`;

type Stamp = { toDate(): Date };
const isStamp = (v: unknown): v is Stamp => !!v && typeof (v as Stamp).toDate === "function";
const WHERES: readonly string[] = ["both", "us", "wi"];

function toMatch(d: QueryDocumentSnapshot): WatchMatch | null {
  const m = d.data() as { billId?: unknown; title?: unknown; foundAt?: unknown; dismissed?: unknown };
  if (m.dismissed === true || typeof m.billId !== "string" || typeof m.title !== "string" || !isStamp(m.foundAt)) return null;
  return { billId: m.billId, title: m.title, foundAt: m.foundAt.toDate() };
}

function toWatch(d: QueryDocumentSnapshot, matches: WatchMatch[]): Watch | null {
  const w = d.data() as Record<string, unknown>;
  const keywords = w.keywords;
  if (!Array.isArray(keywords) || !keywords.every((k) => typeof k === "string") || typeof w.where !== "string" || !WHERES.includes(w.where)) return null;
  if (!isStamp(w.createdAt) || !isStamp(w.lastRunAt)) return null;
  return {
    id: d.id,
    keywords: keywords as string[],
    where: w.where as WatchWhere,
    from: w.from === "article" ? "article" : "typed",
    paused: w.paused === true,
    createdAt: w.createdAt.toDate(),
    lastRunAt: w.lastRunAt.toDate(),
    skipped: (Array.isArray(w.skipped) ? w.skipped : []).filter((p): p is WatchPlace => p === "us" || p === "wi"),
    matches,
  };
}

/** Newest watch first; matches newest first, dismissed ones left out. A damaged document is skipped, not fatal. */
export async function listWatches(db: Firestore, uid: string, ledger: Ledger): Promise<Watch[]> {
  await ledger.append({ task: "Load your topic watches", where: "account", door: "none", sent: "Request for your topic watches and their matches" });
  const snapshot = await getDocs(collection(db, `users/${uid}/topicWatches`));
  const watches = await Promise.all(
    snapshot.docs.map(async (d) => {
      const found = await getDocs(collection(db, matchesPath(uid, d.id)));
      const matches = found.docs.flatMap((m) => toMatch(m) ?? []).sort((a, b) => b.foundAt.getTime() - a.foundAt.getTime());
      return toWatch(d, matches);
    }),
  );
  return watches.flatMap((w) => w ?? []).sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
}

/** Every watch ID, read straight from the collection with no parsing: a damaged document is still listed, so Delete everything reaches it. */
export async function listWatchIds(db: Firestore, uid: string, ledger: Ledger): Promise<string[]> {
  await ledger.append({ task: "Load your topic watches", where: "account", door: "none", sent: "Request for your topic watches and their matches" });
  return (await getDocs(collection(db, `users/${uid}/topicWatches`))).docs.map((d) => d.id);
}

export async function setPaused(db: Firestore, uid: string, id: string, paused: boolean, ledger: Ledger): Promise<void> {
  await ledger.append({ task: paused ? "Pause topic watch" : "Resume topic watch", where: "account", door: "none", sent: `Watch ID: ${id}` });
  await updateDoc(doc(db, watchPath(uid, id)), { paused });
}

export async function dismissMatch(db: Firestore, uid: string, id: string, billId: string, ledger: Ledger): Promise<void> {
  await ledger.append({ task: "Dismiss a watch match", where: "account", door: "none", sent: `Bill ID: ${billId}` });
  await updateDoc(doc(db, `${matchesPath(uid, id)}/${billId}`), { dismissed: true });
}

/** Deletes every listed bill, dismissed ones too, then the watch itself, in one batch. */
export async function deleteWatch(db: Firestore, uid: string, id: string, ledger: Ledger): Promise<void> {
  const found = await getDocs(collection(db, matchesPath(uid, id)));
  await ledger.append({ task: "Delete topic watch", where: "account", door: "none", sent: `Watch ID ${id} and its ${found.docs.length} listed bills` });
  const batch = writeBatch(db);
  for (const m of found.docs) batch.delete(m.ref);
  batch.delete(doc(db, watchPath(uid, id)));
  await batch.commit();
}
