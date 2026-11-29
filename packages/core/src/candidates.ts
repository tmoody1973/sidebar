// Finds bill-number candidates in article text with plain patterns. No model.
// Candidates are only leads: the on-device check and the official record decide.

import type { BillType, Jurisdiction } from "./billId";

export interface Candidate {
  raw: string;
  jurisdiction: Jurisdiction;
  type: BillType;
  number: number;
  /** Model context for the on-device checks: sentences split at . ! ? only (a wider window; see quoteSnippet). */
  snippet: string;
  /** For display only: also split at blank lines, so menus and headings stay out of the quote. */
  quoteSnippet: string;
  index: number;
  /** "Senate Bill 761" can be federal or Wisconsin; the on-device check decides. */
  ambiguous?: boolean;
}

const MAX_CANDIDATES = 10;
const MAX_SNIPPET = 600;

// Optional dot, optional space between abbreviation parts: "H.R.", "HR", "H. R.".
const p = (s: string) => s.split(" ").map((part) => `${part}\\.?`).join("\\s?");

// Longer forms first so "H.Con.Res." is not read as "H.R.".
const FEDERAL: ReadonlyArray<[BillType, string]> = [
  ["hconres", p("H Con Res")],
  ["sconres", p("S Con Res")],
  ["hjres", `${p("H J Res")}|House Joint Resolution`],
  ["sjres", p("S J Res")],
  ["hres", p("H Res")],
  ["sres", p("S Res")],
  ["hr", `${p("H R")}|House Bill`],
  ["s", "S(?:\\.\\s?|\\s)"], // "S. 456", "S.456" or Roll Call's "S 1837"; never a bare "S4"
];

const WISCONSIN: ReadonlyArray<[BillType, string]> = [
  ["ajr", "AJR|Assembly Joint Resolution"],
  ["sjr", "SJR"],
  ["ab", "AB|Assembly Bill"],
  ["sb", "SB"],
];

// Written out, these are used for Congress and for Wisconsin alike.
const EITHER: ReadonlyArray<[BillType, string]> = [
  ["sjr", "Senate Joint Resolution"],
  ["sb", "Senate Bill"],
];

const NUMBER = "\\s?([1-9]\\d{0,4})(?![\\d,]\\d)";

const PATTERN = new RegExp(
  [
    ...FEDERAL.map(([type, form]) => `(?<us_${type}>(?<![A-Za-z.])(?:${form})${NUMBER.replace("(", `(?<n_us_${type}>`)})`),
    ...WISCONSIN.map(([type, form]) => `(?<wi_${type}>\\b(?:${form})${NUMBER.replace("(", `(?<n_wi_${type}>`)})`),
    ...EITHER.map(([type, form]) => `(?<either_${type}>\\b(?:${form})${NUMBER.replace("(", `(?<n_either_${type}>`)})`),
  ].join("|"),
  "g",
);

// A sentence ends at . ! or ? followed by whitespace and a capital letter or quote,
// so "H.R. 2" (dot then digit) is never a sentence end. Titles and initials ("Rep. Shannon",
// "Richard J. Durbin") are not sentence ends: splitting there cut bills off from their subject.
// ponytail: fixed abbreviation list; a sentence that really ends in "Sen." just gets a longer snippet.
const SENTENCE_END = /(?<!\b(?:Rep|Reps|Sen|Sens|Gov|Lt|Gen|Mr|Mrs|Ms|Dr|St|Jr|Sr|Rev|Sgt|No|Inc|Co|Corp|vs|[A-Z]))[.!?]["'”’)\]]?\s+(?=["'“‘(\[]?[A-Z])/g;

// For the quote only, a blank line ends a sentence too: extractPage ends every block with one, so a menu or
// breadcrumb with no full stop stays out of what the reader sees (congress.gov, 2026-11-29). The model's snippet
// keeps the wider window: cut at blank lines, a story whose bill appears only in headings gave the on-device
// check headings alone, and it passed a wrong bill (C3, H.R. 44, 2026-11-29).
const BLOCK_END = /\n[ \t]*\n\s*/g;

function sentenceStarts(text: string, blocks = false): number[] {
  const starts = new Set([0]);
  for (const m of text.matchAll(SENTENCE_END)) starts.add(m.index + m[0].length);
  if (blocks) for (const m of text.matchAll(BLOCK_END)) starts.add(m.index + m[0].length);
  return [...starts].sort((a, b) => a - b);
}

function snippetAround(text: string, starts: number[], index: number, length: number): string {
  // Last sentence start at or before the match.
  let lo = 0;
  let hi = starts.length - 1;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (starts[mid]! <= index) lo = mid;
    else hi = mid - 1;
  }
  // The sentence before, this one and the next: stories often say what a bill does just before its number (B3).
  const from = starts[Math.max(0, lo - 1)]!;
  const to = starts[lo + 2] ?? text.length;
  const full = text.slice(from, to).trim();
  if (full.length <= MAX_SNIPPET) return full;
  const offset = index - from;
  const windowStart = Math.max(0, Math.min(offset - Math.floor((MAX_SNIPPET - length) / 2), full.length - MAX_SNIPPET));
  return full.slice(windowStart, windowStart + MAX_SNIPPET).trim();
}

export function findBillCandidates(text: string): Candidate[] {
  const starts = sentenceStarts(text);
  const quoteStarts = sentenceStarts(text, true);
  const seen = new Set<string>();
  const found: Candidate[] = [];

  for (const m of text.matchAll(PATTERN)) {
    const groups = m.groups ?? {};
    const key = Object.keys(groups).find((k) => !k.startsWith("n_") && groups[k] !== undefined);
    if (!key) continue;
    const [prefix, type] = key.split("_") as [Jurisdiction | "either", BillType];
    const jurisdiction: Jurisdiction = prefix === "either" ? "wi" : prefix;
    const number = Number(groups[`n_${key}`]);
    const id = `${jurisdiction}-${type}-${number}`;
    if (seen.has(id)) continue;
    seen.add(id);
    const raw = m[0];
    const snippet = snippetAround(text, starts, m.index, raw.length);
    const quoteSnippet = snippetAround(text, quoteStarts, m.index, raw.length);
    found.push({ raw, jurisdiction, type, number, index: m.index, snippet, quoteSnippet, ...(prefix === "either" ? { ambiguous: true } : {}) });
    if (found.length === MAX_CANDIDATES) break;
  }
  return found;
}
