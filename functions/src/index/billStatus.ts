// GovInfo bulk "bill status" XML (one file per bill) -> an index record. Fields are read from the bill's own
// direct children (found by nesting depth, not by indentation), so nested blocks such as <relatedBills>, which
// repeat <title>, <latestAction> and <policyArea>, can never be mistaken for the bill's own values. No XML library.

import { formatBillId } from "@sidebar/core";
import { collapse, cut, decodeHtml, decodeXml, type IndexedBill } from "./types";

const TYPES: Record<string, "hr" | "s" | "hjres" | "sjres"> = { HR: "hr", S: "s", HJRES: "hjres", SJRES: "sjres" };
const MAX_LINE = 400;
// Policy area first, then the legislative subject terms. The source lists terms alphabetically, so a longer
// list is cut alphabetically (a bill with more than 29 terms loses the last ones).
const MAX_SUBJECTS = 30;

const TAG = /<!\[CDATA\[[\s\S]*?\]\]>|<!--[\s\S]*?-->|<\?[\s\S]*?\?>|<(\/?)([A-Za-z_][\w:.-]*)[^>]*?(\/?)>/g;

/** Inner text of each direct child of `xml`, by element name (first occurrence wins). Skips CDATA and comments. */
function children(xml: string): Map<string, string> {
  const out = new Map<string, string>();
  let depth = 0;
  let name = "";
  let start = 0;
  for (const m of xml.matchAll(TAG)) {
    const tag = m[2];
    if (tag === undefined) continue;
    const at = m.index ?? 0;
    if (m[1] === "/") {
      depth--;
      if (depth === 0 && !out.has(name)) out.set(name, xml.slice(start, at));
    } else if (m[3] === "/") {
      if (depth === 0 && !out.has(tag)) out.set(tag, "");
    } else {
      if (depth === 0) { name = tag; start = at + m[0].length; }
      depth++;
    }
  }
  return out;
}

const inner = (xml: string, tag: string): string | undefined =>
  new RegExp(`<${tag}>([\\s\\S]*?)</${tag}>`).exec(xml)?.[1];
const items = (xml: string): string[] => [...xml.matchAll(/<item>([\s\S]*?)<\/item>/g)].map((m) => m[1] ?? "");
const text = (s: string | undefined): string => decodeXml(s ?? "").trim();

interface Titled { type: string; title: string }

/** Display Title (the name Congress.gov shows), else the bill-level title, else "Official Title as Introduced". */
function titleOf(kids: Map<string, string>, titles: Titled[]): string | undefined {
  const display = titles.find((t) => t.type === "Display Title" && t.title);
  const official = titles.find((t) => t.type.startsWith("Official Title as Introduced") && t.title);
  return display?.title || text(kids.get("title")) || official?.title || undefined;
}

const BLOCK_MARK = "\u0001"; // where a block tag or <br> was
const INLINE_MARK = "\u0002"; // where any other tag was

/** Rule 1: removes the bill's own title from the start, once, when the title ends there: at the end of the
 *  text, at a full stop, or at a tag. Only an exact copy of an official title is removed. Null if no match. */
function dropTaggedTitle(text: string, titles: Set<string>): string | null {
  const body = text.replace(/^[\s\u0001\u0002]+/, "");
  for (const title of longestFirst(titles)) {
    const bare = title.replace(/\.$/, "");
    if (!bare || !body.startsWith(bare)) continue;
    const rest = body.slice(bare.length);
    const next = /\S/.exec(rest)?.[0];
    if (next === undefined || next === "." || next === BLOCK_MARK || next === INLINE_MARK) {
      return rest.replace(/^\s*\.?[\s\u0001\u0002]*/, "");
    }
  }
  return null;
}

const OPENING = /\b(?:This|The) (?:bill|act|joint resolution|concurrent resolution|resolution)\b/;
const MAX_ECHO_GAP = 80;

/** Rule 2, on plain text: the title (a label that may run on, e.g. "… Act of 2025 or the POST Act") followed within
 *  80 characters, with no full stop between, by the summary's standard opening: drop everything before the opening. */
function dropUntaggedTitle(plain: string, titles: Set<string>): string | null {
  for (const title of longestFirst(titles)) {
    const bare = title.replace(/\.$/, "");
    if (!bare || !plain.startsWith(bare)) continue;
    const rest = plain.slice(bare.length);
    const opening = OPENING.exec(rest);
    if (!opening || opening.index > MAX_ECHO_GAP) continue;
    if (rest.slice(0, opening.index).replace(/^\./, "").includes(".")) continue;
    return rest.slice(opening.index);
  }
  return null;
}

const longestFirst = (titles: Set<string>): string[] => [...titles].sort((x, y) => y.length - x.length);

/** The newest summary's text. It is HTML inside XML: CDATA is taken raw, otherwise XML-unescaped once; then tags are
 *  removed and HTML entities decoded once. The bill's own title is dropped from the start; 400 characters. */
function summaryLine(summariesXml: string, ownTitles: Set<string>): string[] {
  const all = [...summariesXml.matchAll(/<summary>([\s\S]*?)<\/summary>/g)].map((m) => ({
    date: inner(m[1] ?? "", "actionDate") ?? "",
    text: inner(m[1] ?? "", "text") ?? "",
  }));
  const newest = all.reduce<(typeof all)[number] | null>((best, s) => (best && best.date > s.date ? best : s), null);
  if (!newest) return [];
  const html = /^\s*<!\[CDATA\[([\s\S]*?)\]\]>\s*$/.exec(newest.text)?.[1] ?? decodeXml(newest.text);
  const marked = html.replace(/<\/?(?:br|p|li|div|ul|ol|tr|h\d)\b[^>]*>/gi, BLOCK_MARK).replace(/<[^>]*>/g, INLINE_MARK);
  const flat = decodeHtml(marked).replace(/\s+/g, " ");
  const unmark = (t: string) => collapse(t.replaceAll(BLOCK_MARK, " ").replaceAll(INLINE_MARK, ""));
  const tagged = dropTaggedTitle(flat, ownTitles);
  const plain = unmark(tagged ?? flat);
  const text = tagged !== null ? plain : dropUntaggedTitle(plain, ownTitles) ?? plain;
  const line = cut(text, MAX_LINE).trim();
  return line ? [line] : [];
}

function subjectsOf(kids: Map<string, string>): string[] {
  const subjects = children(kids.get("subjects") ?? "");
  const policy = inner(kids.get("policyArea") ?? subjects.get("policyArea") ?? "", "name");
  const legislative = items(subjects.get("legislativeSubjects") ?? "").map((i) => inner(i, "name"));
  const all = [policy, ...legislative].map(text).filter(Boolean);
  return [...new Set(all)].slice(0, MAX_SUBJECTS);
}

/** null when the file has no usable bill type, number, congress or title (resolutions are not indexed). */
export function parseBillStatus(xml: string): IndexedBill | null {
  const open = /<bill>/.exec(xml);
  const end = xml.lastIndexOf("</bill>");
  if (!open || end < open.index) return null;
  const kids = children(xml.slice(open.index + open[0].length, end));
  const type = TYPES[text(kids.get("type"))];
  const number = Number(text(kids.get("number")));
  const congress = Number(text(kids.get("congress")));
  const titles = items(kids.get("titles") ?? "").map((i) => ({ type: text(inner(i, "titleType")), title: text(inner(i, "title")) }));
  const title = titleOf(kids, titles);
  if (!type || !Number.isInteger(number) || number < 1 || !Number.isInteger(congress) || congress < 1 || !title) return null;
  const own = new Set([title, ...titles.filter((t) => t.type.startsWith("Short Title")).map((t) => t.title)]);
  return {
    billId: formatBillId({ jurisdiction: "us", congressOrSession: congress, type, number }),
    title,
    lines: summaryLine(kids.get("summaries") ?? "", own),
    subjects: subjectsOf(kids),
    sponsorId: /<bioguideId>([A-Z]\d{6})<\/bioguideId>/.exec(kids.get("sponsors") ?? "")?.[1] ?? null,
    updated: /<actionDate>(\d{4}-\d{2}-\d{2})<\/actionDate>/.exec(kids.get("latestAction") ?? "")?.[1] ?? "",
  };
}

/** For each field, the share (0 to 1) of bills where it is present. The nightly build compares this with
 *  yesterday's to notice a silent format change. */
export function fieldCoverage(bills: readonly IndexedBill[]): { sponsor: number; updated: number; subjects: number } {
  const share = (has: (b: IndexedBill) => boolean) => (bills.length ? bills.filter(has).length / bills.length : 0);
  return { sponsor: share((b) => b.sponsorId !== null), updated: share((b) => b.updated !== ""), subjects: share((b) => b.subjects.length > 0) };
}
