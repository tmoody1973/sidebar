// Which Congress or Wisconsin session an article most likely means, from its date.

// A Congress starts on January 3 of an odd year; the 1st began in 1789.
export function congressForDate(d: Date): number {
  const year = d.getUTCFullYear();
  const congress = Math.floor((year - 1789) / 2) + 1;
  const beforeStart = year % 2 === 1 && d.getUTCMonth() === 0 && d.getUTCDate() < 3;
  return beforeStart ? congress - 1 : congress;
}

// ponytail: Wisconsin's biennium starts in early January of an odd year; the first
// few days of January are counted as the new session. Exact start dates if it matters.
export function wiSessionForDate(d: Date): number {
  const year = d.getUTCFullYear();
  return year % 2 === 1 ? year : year - 1;
}

const MONTHS: Record<string, number> = {
  jan: 0, feb: 1, mar: 2, apr: 3, may: 4, jun: 5, jul: 6, aug: 7, sep: 8, sept: 8, oct: 9, nov: 10, dec: 11,
};

const ISO = /^(\d{4})-(\d{2})-(\d{2})(?:[T ].*)?$/;
const DATELINE = /\b(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sept?|Oct|Nov|Dec)[a-z]*\.?\s+(\d{1,2}),\s+(\d{4})\b/i;

function validUtc(year: number, month: number, day: number): Date | null {
  const date = new Date(Date.UTC(year, month, day, 12));
  return date.getUTCMonth() === month && date.getUTCDate() === day ? date : null;
}

function fromIso(value: string): Date | null {
  const m = ISO.exec(value.trim());
  if (!m) return null;
  if (!validUtc(Number(m[1]), Number(m[2]) - 1, Number(m[3]))) return null;
  const parsed = new Date(value.includes("T") ? value : `${value.slice(0, 10)}T12:00:00Z`);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

function fromDateline(value: string): Date | null {
  const m = DATELINE.exec(value);
  if (!m) return null;
  const month = MONTHS[m[1]!.toLowerCase()];
  return month === undefined ? null : validUtc(Number(m[3]), month, Number(m[2]));
}

export function parsePublishDate(meta: { published?: string; dateline?: string }): Date | null {
  return (meta.published ? fromIso(meta.published) : null) ?? (meta.dateline ? fromDateline(meta.dateline) : null);
}

export function resolveDefault(publishDate: Date | null, now: Date): { congress: number; wiSession: number; assumed: true } {
  const date = publishDate ?? now;
  return { congress: congressForDate(date), wiSession: wiSessionForDate(date), assumed: true };
}
