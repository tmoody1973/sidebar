// The Wisconsin Legislature's "Subject Index to Legislation" (paged HTML, read 2026-11-30) -> index records.
// A heading is <div class="qsSubject …"><a class="reference" …>slug</a>Heading as printed</div>; a bill line is
// <div class="qsAbstract …">description - <a rel="session/2025/REG/AB88" …>AB88</a></div>.

import { formatBillId } from "@sidebar/core";
import { cut, plainText, type IndexedBill } from "./types";

const ORIGIN = "https://docs.legis.wisconsin.gov";
const TYPES: Record<string, "ab" | "sb" | "ajr" | "sjr"> = { AB: "ab", SB: "sb", AJR: "ajr", SJR: "sjr" };
const MAX_LINES = 6;
const MAX_LINE = 300;

export interface SubjectIndexEntry { heading: string; line: string; billId: string }
export interface SubjectIndexPage {
  entries: SubjectIndexEntry[];
  /** Absolute URL of the "Down" link, or null on the last page. */
  next: string | null;
  /** The heading in force at the end of the page: pass it as `carry` for the next page. */
  lastHeading: string | null;
}

/** The heading as printed; null for a pure cross-reference ("X, see Y"), which has no entries. */
function headingOf(inner: string): string | null {
  const printed = plainText(inner.replace(/<a class="reference"[^>]*>[\s\S]*?<\/a>/, ""));
  const also = printed.indexOf(", see also ");
  if (also >= 0) return printed.slice(0, also).trim() || null;
  return printed.includes(", see ") || !printed ? null : printed;
}

export function parseSubjectIndexPage(html: string, session: number, carry?: string): SubjectIndexPage {
  const entries: SubjectIndexEntry[] = [];
  let heading = carry ?? null;
  for (const m of html.matchAll(/<div class="([^"]*(?<![\w-])qs(?:Subject|Abstract)(?![\w-])[^"]*)"[^>]*>([\s\S]*?)<\/div>/g)) {
    const tokens = (m[1] ?? "").split(/\s+/);
    const body = m[2] ?? "";
    if (tokens.includes("qsSubject")) {
      heading = headingOf(body);
      continue;
    }
    if (!tokens.includes("qsAbstract") || !heading) continue;
    // "description - <a rel=session/…>AB1</a>[ <a …>SB2</a>]": one entry per bill anchor, same line.
    const first = body.search(/<a\s+rel="session\//);
    const lead = first < 0 ? null : /^([\s\S]*) - \s*$/.exec(body.slice(0, first));
    const line = plainText(lead?.[1] ?? "");
    if (!line) continue;
    for (const a of body.slice(first).matchAll(/<a\s+rel="session\/\d+\/\w+\/([A-Z]+)(\d+)"/g)) {
      const type = TYPES[a[1] ?? ""];
      if (type) entries.push({ heading, line, billId: formatBillId({ jurisdiction: "wi", congressOrSession: session, type, number: Number(a[2]) }) });
    }
  }
  const href = /<div class=['"]navigation['"]>\s*<a href=['"]([^'"]*down=1)['"]/.exec(html)?.[1];
  return { entries, next: href ? new URL(href, ORIGIN).href : null, lastHeading: heading };
}

/** One record per bill: title is its first line, lines (at most 6) and subjects are unique, in page order. */
export function groupWisconsin(entries: readonly SubjectIndexEntry[]): IndexedBill[] {
  const byBill = new Map<string, { lines: string[]; subjects: string[] }>();
  for (const e of entries) {
    const prev = byBill.get(e.billId) ?? { lines: [], subjects: [] };
    const line = cut(e.line, MAX_LINE).trim();
    byBill.set(e.billId, {
      lines: prev.lines.includes(line) || prev.lines.length >= MAX_LINES ? prev.lines : [...prev.lines, line],
      subjects: prev.subjects.includes(e.heading) ? prev.subjects : [...prev.subjects, e.heading],
    });
  }
  return [...byBill].map(([billId, { lines, subjects }]) => ({ billId, title: lines[0] ?? "", lines, subjects, sponsorId: null, updated: "" }));
}
