// What a topic watch says: its meta line, how a match is tagged, and what the ledger records when one is created.
// Pure functions; nothing here reads the network. "Moved" is computed from the official record at display time (decision W2).

import { stageFromRecord, stageLabel, WHERE_LABEL, type BillRecord, type WatchPlace, type WatchWhere } from "@sidebar/core";
import { chamberLabel, shortDate } from "../docket/rows";

export interface WatchMatch { billId: string; title: string; foundAt: Date }
export interface Watch {
  id: string;
  keywords: string[];
  where: WatchWhere;
  from: "typed" | "article";
  paused: boolean;
  createdAt: Date;
  lastRunAt: Date;
  skipped: WatchPlace[];
  /** Undismissed matches only. */
  matches: WatchMatch[];
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const pad = (n: number) => String(n).padStart(2, "0");
/** The reader's local calendar day as YYYY-MM-DD. */
export const localDay = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const clock = (d: Date) => `${d.getHours() % 12 || 12}:${pad(d.getMinutes())} ${d.getHours() < 12 ? "AM" : "PM"}`;

/** "today, 2:00 AM", "yesterday, 2:00 AM", "Nov 28, 2:00 AM", and "Nov 28, 2025, 2:00 AM" in another year. */
export function checkedLabel(at: Date, now: Date): string {
  const day = localDay(at);
  if (day === localDay(now)) return `today, ${clock(at)}`;
  const before = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1);
  if (day === localDay(before)) return `yesterday, ${clock(at)}`;
  return `${shortDate(day, now)}, ${clock(at)}`;
}

const PLACE_NAME: Record<WatchPlace, string> = { us: "Congress", wi: "Wisconsin" };

export function metaLine(w: Watch, now: Date): string {
  const parts = [`${WHERE_LABEL[w.where]} · last checked ${checkedLabel(w.lastRunAt, now)}`];
  if (w.from === "article") parts.push(`from an article you read ${shortDate(localDay(w.createdAt), now)}`);
  if (w.paused) parts.push("paused");
  // The nightly check has not run yet (lastRunAt is still the creation time): a skipped place failed as the watch was created.
  const neverChecked = w.lastRunAt.getTime() === w.createdAt.getTime();
  for (const place of w.skipped) {
    parts.push(
      neverChecked
        ? `${PLACE_NAME[place]} was not searched when you created this watch. Sidebar tries again tonight.`
        : `${PLACE_NAME[place]} not checked: Sidebar's ${PLACE_NAME[place]} index is out of date.`,
    );
  }
  return parts.join(" · ");
}

/** Moved: the official record has an action dated after the day Sidebar found the bill. Otherwise New. */
export function matchTag(foundAt: Date, record: BillRecord | null): "new" | "moved" {
  const latest = record?.latestAction?.date?.slice(0, 10);
  return latest && latest > localDay(foundAt) ? "moved" : "new";
}

/** "U.S. House · Reported by committee Nov 19": every word from the official record. */
export function matchNote(record: BillRecord, now: Date): string {
  const date = shortDate(record.latestAction?.date ?? null, now);
  return `${chamberLabel(record)} · ${stageLabel(record, stageFromRecord(record))}${date ? ` ${date}` : ""}`;
}

/** The ledger row for creating a watch: exactly the words, the place and where they are kept. */
export function createWatchSent(keywords: readonly string[], where: WatchWhere, from: "typed" | "article", chosenBy: "device" | "cloud" = "device"): string {
  const words = keywords.map((k) => `"${k}"`).join(", ");
  const lead = from === "typed" ? "Keywords you chose" : chosenBy === "cloud" ? "Keywords chosen by the cloud model from the story" : "Keywords chosen on this device from the story";
  return `${lead}: ${words}. Where: ${WHERE_LABEL[where]}. Saved to your Sidebar account and checked against official records every night.`;
}
