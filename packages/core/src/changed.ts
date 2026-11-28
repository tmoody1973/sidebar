// "Changed since you last looked": compares the last action the user saw with the current record.

import type { BillRecord } from "./record";

export interface LastSeen {
  lastSeenActionDate: string | null;
  lastSeenActionText: string | null;
}

export function changedSince(saved: LastSeen, current: BillRecord): { changed: boolean; from: string | null; to: string | null } {
  const now = current.latestAction;
  if (!now) return { changed: false, from: saved.lastSeenActionText, to: null };
  const changed = now.date !== saved.lastSeenActionDate || now.text !== saved.lastSeenActionText;
  return { changed, from: saved.lastSeenActionText, to: now.text };
}

export function lastSeenOf(r: BillRecord): LastSeen {
  return { lastSeenActionDate: r.latestAction?.date ?? null, lastSeenActionText: r.latestAction?.text.slice(0, 1000) ?? null };
}
