// Finds bill-number candidates in article text with plain patterns. No model.
// Candidates are only leads: the on-device check and the official record decide.

import type { BillType, Jurisdiction } from "./billId";

export interface Candidate {
  raw: string;
  jurisdiction: Jurisdiction;
  type: BillType;
  number: number;
  snippet: string;
  index: number;
}

const MAX_CANDIDATES = 10;
const MAX_SNIPPET = 400;

// Optional dot, optional space between abbreviation parts: "H.R.", "HR", "H. R.".
const p = (s: string) => s.split(" ").map((part) => `${part}\\.?`).join("\\s?");

// Longer forms first so "H.Con.Res." is not read as "H.R.".
const FEDERAL: ReadonlyArray<[BillType, string]> = [
  ["hconres", p("H Con Res")],
  ["sconres", p("S Con Res")],
  ["hjres", p("H J Res")],
  ["sjres", p("S J Res")],
  ["hres", p("H Res")],
  ["sres", p("S Res")],
  ["hr", p("H R")],
  ["s", "S\\."], // bare "S" needs its dot, or "S 4" in prose would match
];

const WISCONSIN: ReadonlyArray<[BillType, string]> = [
  ["ajr", "AJR|Assembly Joint Resolution"],
  ["sjr", "SJR|Senate Joint Resolution"],
  ["ab", "AB|Assembly Bill"],
  ["sb", "SB|Senate Bill"],
];

const NUMBER = "\\s?([1-9]\\d{0,4})(?![\\d,]\\d)";

const PATTERN = new RegExp(
  [
    ...FEDERAL.map(([type, form]) => `(?<us_${type}>(?<![A-Za-z.])${form}${NUMBER.replace("(", `(?<n_us_${type}>`)})`),
    ...WISCONSIN.map(([type, form]) => `(?<wi_${type}>\\b(?:${form})${NUMBER.replace("(", `(?<n_wi_${type}>`)})`),
  ].join("|"),
  "g",
);

// A sentence ends at . ! or ? followed by whitespace and a capital letter or quote,
// so "H.R. 2" (dot then digit) is never a sentence end.
const SENTENCE_END = /[.!?]["')\]]?\s+(?=["'(\[]?[A-Z])/g;

function sentenceStarts(text: string): number[] {
  const starts = [0];
  for (const m of text.matchAll(SENTENCE_END)) starts.push(m.index + m[0].length);
  return starts;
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
  const from = starts[lo]!;
  const to = starts[lo + 2] ?? text.length; // this sentence plus the next one
  const full = text.slice(from, to).trim();
  if (full.length <= MAX_SNIPPET) return full;
  const offset = index - from;
  const windowStart = Math.max(0, Math.min(offset - Math.floor((MAX_SNIPPET - length) / 2), full.length - MAX_SNIPPET));
  return full.slice(windowStart, windowStart + MAX_SNIPPET).trim();
}

export function findBillCandidates(text: string): Candidate[] {
  const starts = sentenceStarts(text);
  const seen = new Set<string>();
  const found: Candidate[] = [];

  for (const m of text.matchAll(PATTERN)) {
    const groups = m.groups ?? {};
    const key = Object.keys(groups).find((k) => !k.startsWith("n_") && groups[k] !== undefined);
    if (!key) continue;
    const [jurisdiction, type] = key.split("_") as [Jurisdiction, BillType];
    const number = Number(groups[`n_${key}`]);
    const id = `${jurisdiction}-${type}-${number}`;
    if (seen.has(id)) continue;
    seen.add(id);
    const raw = m[0];
    found.push({ raw, jurisdiction, type, number, index: m.index, snippet: snippetAround(text, starts, m.index, raw.length) });
    if (found.length === MAX_CANDIDATES) break;
  }
  return found;
}
