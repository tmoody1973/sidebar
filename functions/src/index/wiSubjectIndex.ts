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
/** A real heading (cross-references excluded); `name` is as printed, without a ", see also …" clause. */
export interface IndexHeading { path: string; name: string }
/** One description div. `headingPath` is `path` without its trailing `/_n`: the heading this line is filed under. */
export interface IndexLine { path: string; headingPath: string; line: string; billIds: string[] }
export interface SubjectIndexPage {
  headings: IndexHeading[];
  lines: IndexLine[];
  /** Absolute URL of the "Down" link, or null on the last page. */
  next: string | null;
}

/** The heading as printed; null for a pure cross-reference ("X, see Y"), which has no entries. */
function headingOf(inner: string): string | null {
  const printed = plainText(inner.replace(/<a class="reference"[^>]*>[\s\S]*?<\/a>/, ""));
  const also = printed.indexOf(", see also ");
  if (also >= 0) return printed.slice(0, also).trim() || null;
  return printed.includes(", see ") || !printed ? null : printed;
}

// The pages overlap (each Down page re-shows the tail of the previous window), so position in a page says nothing
// about a line's heading. Every div carries its own data-path; a line's heading path is its path without "/_n".
export function parseSubjectIndexPage(html: string, session: number): SubjectIndexPage {
  const headings: IndexHeading[] = [];
  const lines: IndexLine[] = [];
  for (const m of html.matchAll(/<div\b([^>]*\bclass="[^"]*(?<![\w-])qs(?:Subject|Abstract)(?![\w-])[^"]*"[^>]*)>([\s\S]*?)<\/div>/g)) {
    const attrs = m[1] ?? "";
    const tokens = (/\bclass="([^"]*)"/.exec(attrs)?.[1] ?? "").split(/\s+/);
    const path = /\bdata-path="([^"]*)"/.exec(attrs)?.[1];
    const body = m[2] ?? "";
    if (!path) continue;
    if (tokens.includes("qsSubject")) {
      const name = headingOf(body);
      if (name) headings.push({ path, name });
      continue;
    }
    const headingPath = /^(.*)\/_\d+$/.exec(path)?.[1];
    if (!tokens.includes("qsAbstract") || !headingPath) continue;
    // "description - <a rel=session/…>AB1</a>[ <a …>SB2</a>]": one line, one id per bill anchor.
    const first = body.search(/<a\s+rel="session\//);
    const lead = first < 0 ? null : /^([\s\S]*) - \s*$/.exec(body.slice(0, first));
    const line = plainText(lead?.[1] ?? "");
    if (!line) continue;
    // Only this session's regular-session links are bills: special sessions (MY6…) restart numbering at 1.
    const billIds = [...new Set([...body.slice(first).matchAll(/<a\s+rel="session\/(\d+)\/REG\/([A-Z]+)(\d+)"/g)].flatMap((a) => {
      const type = TYPES[a[2] ?? ""];
      return type && Number(a[1]) === session ? [formatBillId({ jurisdiction: "wi", congressOrSession: session, type, number: Number(a[3]) })] : [];
    }))];
    lines.push({ path, headingPath, line, billIds });
  }
  const href = /<div class=['"]navigation['"]>\s*<a href=['"]([^'"]*down=1)['"]/.exec(html)?.[1];
  return { headings, lines, next: href ? new URL(href, ORIGIN).href : null };
}

/** Joins all pages: heading names by path (first seen wins), each line once, filed under the heading its path names. */
export function resolveWisconsin(pages: readonly SubjectIndexPage[]): { entries: SubjectIndexEntry[]; lines: number; repeated: number; unresolved: number } {
  const names = new Map<string, string>();
  for (const page of pages) for (const h of page.headings) if (!names.has(h.path)) names.set(h.path, h.name);
  const seen = new Set<string>();
  const entries: SubjectIndexEntry[] = [];
  let repeated = 0;
  let unresolved = 0;
  for (const page of pages) {
    for (const l of page.lines) {
      if (seen.has(l.path)) { repeated++; continue; }
      seen.add(l.path);
      const heading = names.get(l.headingPath);
      if (heading === undefined) { unresolved++; continue; }
      for (const billId of l.billIds) entries.push({ heading, line: l.line, billId });
    }
  }
  return { entries, lines: seen.size, repeated, unresolved };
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
