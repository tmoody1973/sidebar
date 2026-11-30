// Stage dates and the action list, computed by code from the stored official actions (rule 4).
// Both read `actionLevel`, the same classifier that sets the stage label, so they cannot disagree.

import type { BillRecord } from "./record";
import { actionLevel, stageFromRecord } from "./stage";

/** Congress.gov is asked for at most this many actions per bill (functions/src/upstream.ts). */
export const HISTORY_CAP = 250;

export interface StageDates {
  /** Date of the earliest action that marks each stage; null when no action marks it. */
  reachedOn: [string | null, string | null, string | null, string | null, string | null];
  /** Date of the earliest action behind the bill's outcome (law, veto, failure); null when none. */
  outcomeOn: string | null;
}

export interface HistoryRow {
  date: string;
  text: string;
}

const earliest = (dates: string[]): string | null => (dates.length === 0 ? null : dates.reduce((a, b) => (b < a ? b : a)));

export function stageDates(r: BillRecord): StageDates {
  const dated = r.actions.filter((a) => a.date !== "");
  const marks = dated.map((a) => ({ date: a.date, ...actionLevel(r, a) }));
  const on = (i: number) => earliest(marks.filter((m) => m.level === i).map((m) => m.date));
  const outcome = stageFromRecord(r).outcome;
  return {
    reachedOn: [earliest(dated.map((a) => a.date)), on(1), on(2), on(3), on(4)],
    outcomeOn: outcome === null ? null : earliest(marks.filter((m) => m.outcome === outcome).map((m) => m.date)),
  };
}

export function historyRows(r: BillRecord): HistoryRow[] {
  // Open States lists oldest first; Congress.gov newest first. Make it newest first, then a stable sort by date.
  const ordered = r.source === "openstates" ? [...r.actions].reverse() : r.actions;
  const seen = new Set<string>();
  const rows: HistoryRow[] = [];
  for (const a of ordered) {
    const key = `${a.date}\n${a.text}`;
    if (a.text === "" || seen.has(key)) continue;
    seen.add(key);
    rows.push({ date: a.date, text: a.text });
  }
  return rows.sort((x, y) => (x.date === y.date ? 0 : x.date < y.date ? 1 : -1));
}

export const historyMayBeCut = (r: BillRecord): boolean => r.source === "congress.gov" && r.actions.length >= HISTORY_CAP;
