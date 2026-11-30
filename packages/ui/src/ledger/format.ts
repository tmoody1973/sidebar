import { toCsv, type LedgerRow, type Where } from "@sidebar/core";

const WORDS: Record<Where, "On-device" | "Cloud" | "Lookup" | "Account"> = {
  "on-device": "On-device",
  cloud: "Cloud",
  lookup: "Lookup",
  account: "Account",
};

export const CSV_HEADER = ["Time", "Task", "Ran where", "What left this device"] as const;

export const whereWord = (w: Where) => WORDS[w];

const sameDay = (a: Date, b: Date) => a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();

/** Local time of a row ("9:42 AM"), plus the day when it is not today ("Nov 28", or "Nov 28, 2025" in another year). */
export function ledgerTime(at: number, now: Date): { day: string | null; time: string } {
  const d = new Date(at);
  // Newer ICU puts a narrow no-break space before AM/PM; plain spaces keep the text the same everywhere.
  const time = d.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" }).replace(/\s/g, " ");
  if (sameDay(d, now)) return { day: null, time };
  const day = d.toLocaleDateString("en-US", d.getFullYear() === now.getFullYear() ? { month: "short", day: "numeric" } : { month: "short", day: "numeric", year: "numeric" });
  return { day, time };
}

/** The export: newest first, as stored; time is ISO 8601 in UTC. */
export function ledgerCsv(rows: readonly LedgerRow[]): string {
  return toCsv([CSV_HEADER, ...rows.map((r) => [new Date(r.at).toISOString(), r.task, whereWord(r.where), r.sent])]);
}
