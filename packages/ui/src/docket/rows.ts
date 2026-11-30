// Pure helpers for the docket page: what each row says, how rows are filtered and grouped, the changed-strip line, the CSV.
import { parseBillId, displayNumber, stageFromRecord, stageLabel, toCsv, changedSince, type BillRecord, type StageResult } from "@sidebar/core";
import type { DocketEntry } from "./data";

export interface DocketRow {
  entry: DocketEntry;
  record: BillRecord | null;
}

export const NO_TOPIC = "No official topic";
export const UNREACHABLE_TITLE = "Could not reach the official record";
const ACTION_TEXT_LIMIT = 120;

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** The number a row shows: the official one, or one built from the bill ID when the lookup failed. */
export function rowNumber(row: DocketRow): string {
  if (row.record) return row.record.displayNumber;
  const parts = parseBillId(row.entry.billId);
  return parts ? displayNumber(parts) : row.entry.billId;
}

export function chamberLabel(r: BillRecord): string {
  if (r.jurisdiction === "us") return r.originChamber === "Senate" ? "U.S. Senate" : "U.S. House";
  return `Wisconsin ${r.originChamber ?? "Legislature"}`;
}

/** "Nov 19" in the current year, "Nov 19, 2025" otherwise, "" when the date is missing or malformed. */
export function shortDate(iso: string | null, now: Date): string {
  const m = iso ? /^(\d{4})-(\d{2})-(\d{2})/.exec(iso) : null;
  if (!m) return "";
  const month = MONTHS[Number(m[2]) - 1];
  if (!month) return "";
  const day = Number(m[3]);
  return Number(m[1]) === now.getFullYear() ? `${month} ${day}` : `${month} ${day}, ${m[1]}`;
}

export type StageKey = "introduced" | "committee" | "one-chamber" | "both-chambers" | "law" | "vetoed" | "failed";

export function stageKey(s: StageResult): StageKey {
  if (s.outcome === "law" || s.reached === 4) return "law";
  if (s.outcome === "vetoed") return "vetoed";
  if (s.outcome === "failed") return "failed";
  if (s.reached === 3) return "both-chambers";
  if (s.reached === 2) return "one-chamber";
  if (s.reached === 1) return "committee";
  return "introduced";
}

export const STAGE_OPTIONS: readonly { key: StageKey | "any"; label: string }[] = [
  { key: "any", label: "Any" },
  { key: "introduced", label: "Introduced" },
  { key: "committee", label: "In committee" },
  { key: "one-chamber", label: "Passed one chamber" },
  { key: "both-chambers", label: "Passed both chambers" },
  { key: "law", label: "Became law" },
  { key: "vetoed", label: "Vetoed" },
  { key: "failed", label: "Did not pass" },
];

export interface DocketFilter {
  query: string;
  place: "all" | "us" | "wi";
  stage: StageKey | "any";
}

export const NO_FILTER: DocketFilter = { query: "", place: "all", stage: "any" };

const squash = (s: string) => s.toLowerCase().replace(/[.\s]/g, "");

export function filterRows(rows: readonly DocketRow[], f: DocketFilter): DocketRow[] {
  const q = f.query.trim().toLowerCase();
  const qSquashed = squash(q);
  return rows.filter(({ entry, record }) => {
    if (f.place !== "all" && !entry.billId.startsWith(`${f.place}-`)) return false;
    if (f.stage !== "any" && (!record || stageKey(stageFromRecord(record)) !== f.stage)) return false;
    if (q === "") return true;
    const number = rowNumber({ entry, record });
    const titles = record ? [record.shortTitle, record.title] : [];
    // Number forms and titles only: the raw bill ID ("us-119-...") would make "us" or "119" match every federal bill.
    return squash(number).includes(qSquashed) || titles.some((t) => t?.toLowerCase().includes(q));
  });
}

const latestDate = (r: DocketRow) => r.record?.latestAction?.date ?? "";

export function groupRows(rows: readonly DocketRow[]): { topic: string; rows: DocketRow[] }[] {
  const byTopic = new Map<string, DocketRow[]>();
  for (const row of rows) {
    const topic = row.record?.policyArea || NO_TOPIC;
    byTopic.set(topic, [...(byTopic.get(topic) ?? []), row]);
  }
  return [...byTopic.entries()]
    .sort(([a], [b]) => (a === NO_TOPIC ? 1 : b === NO_TOPIC ? -1 : a.localeCompare(b)))
    .map(([topic, list]) => ({ topic, rows: [...list].sort((a, b) => latestDate(b).localeCompare(latestDate(a)) || rowNumber(a).localeCompare(rowNumber(b))) }));
}

/** The stage a bill had on a given day: only the actions dated on or before it count, and a later law number is ignored. */
export function stageAsOf(r: BillRecord, isoDate: string): StageResult {
  return stageFromRecord({ ...r, actions: r.actions.filter((a) => a.date <= isoDate), lawNumber: null });
}

/** The second line of a changed-strip item, or null when the bill has not changed since the reader last looked. */
export function changeLine(entry: DocketEntry, r: BillRecord, now: Date): string | null {
  if (!changedSince(entry, r).changed || !r.latestAction) return null;
  const when = shortDate(r.latestAction.date, now);
  const after = stageLabel(r, stageFromRecord(r));
  // With no stored last-seen date there is no "before" stage, so say only what the official record says is new.
  if (entry.lastSeenActionDate) {
    const before = stageLabel(r, stageAsOf(r, entry.lastSeenActionDate));
    if (before !== after) return `Moved: ${before} → ${after}, ${when}`;
  }
  const text = r.latestAction.text;
  return `New: ${text.length > ACTION_TEXT_LIMIT ? `${text.slice(0, ACTION_TEXT_LIMIT)}…` : text}, ${when}`;
}

export const CSV_HEADER = ["Bill", "Title", "Where", "Stage", "Last action date", "Last action", "Topic", "Official record"] as const;

export function docketCsv(rows: readonly DocketRow[]): string {
  const lines = rows.map((row) => {
    const r = row.record;
    return [
      rowNumber(row),
      r ? (r.shortTitle ?? r.title) : UNREACHABLE_TITLE,
      r ? chamberLabel(r) : "",
      r ? stageLabel(r, stageFromRecord(r)) : "",
      r?.latestAction?.date ?? "",
      r?.latestAction?.text ?? "",
      r ? (r.policyArea || NO_TOPIC) : "",
      r?.officialUrl ?? "",
    ];
  });
  return toCsv([CSV_HEADER, ...lines]);
}

export type FocusTarget = { kind: "row"; billId: string } | { kind: "topic"; topic: string } | { kind: "page" };

/** Where keyboard focus goes after a row is removed: the next row in its table, else the previous, else its group heading, else the page heading. */
export function focusAfterRemove(groups: readonly { topic: string; rows: readonly DocketRow[] }[], billId: string): FocusTarget {
  for (const g of groups) {
    const i = g.rows.findIndex((r) => r.entry.billId === billId);
    if (i < 0) continue;
    const neighbour = g.rows[i + 1] ?? g.rows[i - 1];
    return neighbour ? { kind: "row", billId: neighbour.entry.billId } : { kind: "topic", topic: g.topic };
  }
  return { kind: "page" };
}
