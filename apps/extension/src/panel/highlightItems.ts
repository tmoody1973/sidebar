// What to mark in the article, built from what the panel already has. The model never supplies a phrase (rule 4):
// each one is a bill number code found, or a lawmaker named in an official record, written as the story wrote it.
// Private text stays on the device: this file reads the article text and returns phrases; it sends nothing.

import { normalizeForMatch } from "../page/normalize";
import type { HighlightItem } from "../page/types";
import type { PipelineResult } from "./pipeline";
import type { RelatedResult } from "./related";

const ROLE = /^(?:Rep\.|Sen\.|Del\.|Resident Commissioner)\s+/;
const TITLE = "(?:Representative|Senator|Delegate|Rep|Sen|Del)\\.?";
const SUFFIX = /^(?:Jr|Sr|II|III|IV)\.?$/;
const chamberOf = (title: string) => (/^Sen/.test(title) ? "senate" : "house");
const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/**
 * The ways the story names a lawmaker, as written: "Rep. Dana Whitfield", "Representative Whitfield", "Dana Whitfield".
 * Never a bare surname ("Foster" is also foster care) and never a name with no role (a committee).
 * sponsorName: the official name with its role, as in the record ("Rep. Jodey C. Arrington").
 */
export function sponsorMentions(text: string, sponsorName: string): string[] {
  if (!ROLE.test(sponsorName)) return [];
  const words = sponsorName.replace(ROLE, "").trim().split(/\s+/).filter((w) => !SUFFIX.test(w));
  const [first, ...rest] = words;
  const surnameWords = rest.filter((w) => !/^[A-Z]\.?$/.test(w));
  if (!first || surnameWords.length === 0) return [];
  const surname = surnameWords.map(escape).join("\\s+");
  const pattern = new RegExp(`(?:(${TITLE})\\s+)?(?:(${escape(first)})\\s+(?:[A-Z]\\.?\\s+)?)?(?<![\\p{L}\\p{N}-])${surname}(?![\\p{L}\\p{N}-])`, "gu");
  const sponsorChamber = chamberOf(sponsorName);
  // Another person with the same surname ("Rep. Bobby Scott" for sponsor David Scott): then a title and surname alone is ambiguous.
  const others = new RegExp(`(?<![\\p{L}])(\\p{Lu}(?:[\\p{L}'’-]+|\\.))\\s+(?:\\p{Lu}\\.?\\s+)?${surname}(?![\\p{L}\\p{N}-])`, "gu");
  const otherFirst = [...text.matchAll(others)].some((m) => m[1] !== first && !new RegExp(`^${TITLE}$`).test(m[1]!));
  const hits = [...text.matchAll(pattern)]
    .filter((m) => m[1] || m[2])
    // A title from the other chamber names someone else; when in doubt, no mark.
    .filter((m) => !m[1] || chamberOf(m[1]) === sponsorChamber)
    .filter((m) => m[2] || !otherFirst)
    .map((m) => m[0]);
  return [...new Set(hits)];
}

export function highlightItems(input: { text: string; result: PipelineResult; related: RelatedResult | null }): HighlightItem[] {
  const { text, result, related } = input;
  const wanted: HighlightItem[] = [];
  if (result.state === "results") {
    for (const card of result.cards) {
      // Only resolved cards: a number that did not resolve is never marked (rule 4).
      if (card.kind !== "card") continue;
      wanted.push({ kind: "bill", text: card.mention });
      if (card.record.sponsor) wanted.push(...sponsorMentions(text, card.record.sponsor.name).map((t): HighlightItem => ({ kind: "person", text: t })));
    }
  }
  if (related?.state === "related") {
    for (const pick of related.picks) {
      if (pick.sponsorName) wanted.push(...sponsorMentions(text, pick.sponsorName).map((t): HighlightItem => ({ kind: "person", text: t })));
    }
  }
  const flat = normalizeForMatch(text);
  const seen = new Set<string>();
  return wanted.filter((item) => {
    const key = `${item.kind}\u0000${normalizeForMatch(item.text)}`;
    if (seen.has(key) || !flat.includes(normalizeForMatch(item.text))) return false;
    seen.add(key);
    return true;
  });
}
