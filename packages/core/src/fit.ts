// Code-side fit gates: run before the on-device title check (spec 7.1 step 5).

import type { BillRecord } from "./record";

export function isPlaceholder(r: BillRecord): boolean {
  return /^reserved for/i.test(r.title) || r.actions.length === 0;
}

const STOP_WORDS = new Set(["act", "bill", "the", "and", "for", "with", "that", "this", "from", "into", "other", "purposes"]);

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
