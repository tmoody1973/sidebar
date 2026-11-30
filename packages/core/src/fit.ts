// Code-side fit gates: run before the on-device title check (spec 7.1 step 5).

import type { BillRecord } from "./record";

export function isPlaceholder(r: BillRecord): boolean {
  return /^reserved for/i.test(r.title) || r.actions.length === 0;
}

// Words every legislative story and record share; overlap on these proves nothing about the topic.
// ponytail: hand list; extend when a test article shows a new false overlap.
export const STOP_WORDS = new Set([
  "act", "bill", "bills", "the", "and", "for", "with", "that", "this", "from", "into", "other", "purposes",
  "would", "will", "also", "more", "than", "only", "such", "some", "each", "their", "they", "have", "been", "about", "after",
  "under", "which", "these", "those", "must", "made", "make", "makes", "year", "years", "million", "billion",
  "state", "states", "federal", "government", "department", "wisconsin", "assembly", "senate", "house", "congress",
  "legislature", "lawmakers", "committee", "passed", "pass", "vote", "votes", "voted", "law", "laws", "public",
  "program", "programs", "require", "requires", "required", "provide", "provides", "current", "relating", "republicans", "democrats",
]);

function keywords(text: string): Set<string> {
  return new Set((text.toLowerCase().match(/[a-z]{4,}/g) ?? []).filter((w) => !STOP_WORDS.has(w)));
}

export function hasKeywords(text: string): boolean {
  return keywords(text).size > 0;
}

export function titleSharesKeyword(articleName: string, officialTitle: string): boolean {
  const title = keywords(officialTitle);
  return [...keywords(articleName)].some((w) => title.has(w));
}

// Topic words both texts use, in the order the first text uses them; "risks" and "risk" count as one.
// Code writes "Title and story both mention: ..." from this, so the reason is a checkable fact, not model text.
export function sharedKeywords(a: string, b: string): string[] {
  const stem = (w: string) => (w.length > 4 && w.endsWith("s") ? w.slice(0, -1) : w);
  const inB = new Set([...keywords(b)].map(stem));
  return [...new Set([...keywords(a)].map(stem))].filter((w) => inB.has(w));
}

