// checkWatches: every night, an hour after the bill index is built, each unpaused watch is searched against the index in
// memory (no upstream request, no model). Only bills the watch has never listed are added, so a dismissal is final.
// Never logs a keyword, a watch name or an account: counts only.

import { warn } from "firebase-functions/logger";
import { congressForDate, placesOf, wiSessionForDate, type WatchPlace } from "@sidebar/core";
import { searchIndex } from "../index/search";
import type { IndexedBill } from "../index/types";
import { MAX_UNDISMISSED_MATCHES, type NewMatch, type WatchListing, type WatchStore } from "./types";

export interface CheckDeps {
  store: WatchStore;
  /** The index `id` if it is fresh, else null. */
  index(id: string): Promise<readonly IndexedBill[] | null>;
  now(): Date;
}
const CONCURRENCY = 20;
export interface CheckSummary { checked: number; added: number; skipped: number; failed: number }

async function checkOne(l: WatchListing, indexOf: (place: WatchPlace) => Promise<readonly IndexedBill[] | null>, now: Date) {
  const skipped: WatchPlace[] = [];
  const found: NewMatch[] = [];
  const { matchIds, undismissed } = await l.matches();
  let room = MAX_UNDISMISSED_MATCHES - undismissed;
  for (const place of placesOf(l.watch.where)) {
    const index = await indexOf(place);
    if (!index) { skipped.push(place); continue; }
    // searchIndex returns at most 20 bills, best first; bills already listed are skipped below, and `room` caps what is added.
    const hits = searchIndex(index, l.watch.keywords, { policyAreas: [], memberIds: [], exclude: matchIds }).filter((b) => b.matched.length > 0);
    for (const b of hits) {
      if (room <= 0) break;
      if (matchIds.has(b.billId) || found.some((f) => f.billId === b.billId)) continue;
      found.push({ billId: b.billId, title: b.title, foundAt: now });
      room -= 1;
    }
  }
  return { skipped, found };
}

export async function runWatchChecks(d: CheckDeps): Promise<CheckSummary> {
  const now = d.now();
  const loaded = new Map<string, Promise<readonly IndexedBill[] | null>>();
  const indexOf = (place: WatchPlace) => {
    const id = place === "us" ? `us-${congressForDate(now)}` : `wi-${wiSessionForDate(now)}`;
    if (!loaded.has(id)) loaded.set(id, d.index(id));
    return loaded.get(id)!;
  };
  const out = { checked: 0, added: 0, skipped: 0, failed: 0 };
  const run = async (l: WatchListing) => {
    try {
      const { skipped, found } = await checkOne(l, indexOf, now);
      const kept = await d.store.finishRun(l.path, { at: now, skipped }, found);
      out.checked += 1;
      if (kept) out.added += found.length;
      if (skipped.length > 0) out.skipped += 1;
    } catch (failure) {
      out.failed += 1;
      warn("A watch could not be checked", { failure: failure instanceof Error ? failure.name : "error" });
    }
  };
  // Watches are checked CONCURRENCY at a time: each needs its own Firestore reads and writes, so one after another is slow at scale.
  let batch: Promise<void>[] = [];
  for await (const l of d.store.listAll()) {
    if (l.watch.paused) continue;
    batch.push(run(l));
    if (batch.length >= CONCURRENCY) {
      await Promise.all(batch);
      batch = [];
    }
  }
  await Promise.all(batch);
  return out;
}
