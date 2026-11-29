// Stories with no bill number (Phase 2.1, decisions 007, 009, 010). The split, after "Beyond Text Generation":
// the model reads the story; code finds real bills; the model makes one fixed-choice decision per bill (all bills in one question);
// code decides what is shown and writes every reason from facts (rule 4).

import type { Issues, RelatedJudgment } from "@sidebar/ai";
import { matchMember, sharedKeywords, type Member, type Votes } from "@sidebar/core";
import type { Page } from "./pipeline";

type Candidate = { billId: string; title: string; sponsorId: string | null };

export interface RelatedDeps {
  members: readonly Member[];
  findIssues(input: { headline: string; text: string }): Promise<Issues>;
  searchRelated(input: { jurisdiction: "us" | "wi"; keywords: string[]; memberIds: string[] }): Promise<Candidate[]>;
  judgeRelatedMany(input: { headline: string; text: string; titles: string[] }): Promise<{ judgment: RelatedJudgment; votes: Votes }[]>;
}

export interface RelatedPick {
  billId: string;
  title: string;
  match: "same policy" | "same area";
  reason: string;
  votes: Votes;
}
export type Jurisdiction = "us" | "wi" | null;
export type RelatedResult =
  | { state: "related"; picks: RelatedPick[]; judged: number; keywords: string[]; jurisdiction: Jurisdiction }
  // not-searched: other state, unclear or no topics (nothing sent); nothing-found: no bill worth judging; none-matched: judged, all different
  | { state: "none"; reason: "not-searched" | "nothing-found" | "none-matched"; judged: number; keywords: string[]; jurisdiction: Jurisdiction }
  | { state: "error" };

const MAX_JUDGED = 4; // all judged together: 2-3 on-device asks in total, about 1.5 s each
const MAX_SHOWN = 3;

function reasonFor(c: Candidate, shared: string[], members: readonly Member[]): string {
  const parts: string[] = [];
  const m = c.sponsorId ? members.find((x) => x.id === c.sponsorId) : undefined;
  if (m) parts.push(`Sponsored by ${m.chamber === "Senate" ? "Sen." : "Rep."} ${m.nickname ?? m.first} ${m.last}, who is named in this story.`);
  if (shared.length > 0) parts.push(`Title and story both mention: ${shared.slice(0, 3).join(", ")}.`);
  return parts.join(" ");
}

export async function findRelated(page: Pick<Page, "title" | "text">, deps: RelatedDeps): Promise<RelatedResult> {
  const issues = await deps.findIssues({ headline: page.title, text: page.text });
  const jurisdiction = issues.jurisdiction === "US" ? "us" : issues.jurisdiction === "Wisconsin" ? "wi" : null;
  // Names stay on the device: a search word that contains a named lawmaker's last name is dropped
  // (the matched member is sent as an ID instead). Review finding 2026-11-28.
  const lastNames = issues.lawmakers.map((l) => l.name.trim().split(/\s+/).at(-1)!.toLowerCase()).filter((n) => n.length >= 2);
  const keywords = issues.topics.filter((t) => !t.toLowerCase().split(/[\s'’-]+/).some((w) => lastNames.includes(w)));
  // Another state or no clear answer: nothing to search, and nothing is sent.
  if (!jurisdiction || keywords.length === 0) return { state: "none", reason: "not-searched", judged: 0, keywords, jurisdiction };

  const memberIds =
    jurisdiction === "us"
      ? [...new Set(issues.lawmakers.flatMap((l) => matchMember(deps.members, { name: l.name }) ?? []))].slice(0, 3)
      : [];

  let candidates: Candidate[];
  try {
    candidates = await deps.searchRelated({ jurisdiction, keywords, memberIds });
  } catch (error) {
    console.error("Related-bill search failed", error);
    return { state: "error" };
  }

  // Code narrows the list: a bill must share a topic word with the story or come from a sponsor the story names.
  // Lawmaker names are removed first, so "Foster" never matches a foster-care bill.
  const names = issues.lawmakers.flatMap((l) => l.name.split(/\s+/));
  const storyWords = [page.title, ...keywords].join(" ").split(/\s+/).filter((w) => !names.includes(w)).join(" ");
  const shortlist = candidates
    .map((c) => ({ c, shared: sharedKeywords(storyWords, c.title) }))
    .map((x) => ({ ...x, score: x.shared.length + (x.c.sponsorId ? 1 : 0) }))
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, MAX_JUDGED);

  const picks: (RelatedPick & { score: number })[] = [];
  const verdicts = shortlist.length > 0 ? await deps.judgeRelatedMany({ headline: page.title, text: page.text, titles: shortlist.map((x) => x.c.title) }) : [];
  for (const [i, { c, shared, score }] of shortlist.entries()) {
    const { judgment, votes } = verdicts[i]!;
    if (judgment === "different") continue;
    picks.push({ billId: c.billId, title: c.title, match: judgment === "same policy" ? "same policy" : "same area", reason: reasonFor(c, shared, deps.members), votes, score });
  }
  // Same policy first; then stronger agreement (2 of 2 before 2 of 3); then the code score.
  const strength = (p: RelatedPick) => p.votes.agree / p.votes.asked;
  picks.sort((a, b) => (a.match !== b.match ? (a.match === "same policy" ? -1 : 1) : strength(b) - strength(a) || b.score - a.score));
  const judged = shortlist.length;
  if (judged === 0) return { state: "none", reason: "nothing-found", judged, keywords, jurisdiction };
  return picks.length > 0
    ? { state: "related", judged, keywords, jurisdiction, picks: picks.slice(0, MAX_SHOWN).map(({ score: _score, ...p }) => p) }
    : { state: "none", reason: "none-matched", judged, keywords, jurisdiction };
}
