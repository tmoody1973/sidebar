// Stories with no bill number (spec Phase 2.1, decisions 007 and 009). Order: read the story on the device,
// match named lawmakers on the device, search official sources with topics and member IDs only, rank on the device.

import type { Issues, RelatedPick } from "@sidebar/ai";
import { matchMember, type Member } from "@sidebar/core";
import type { Page } from "./pipeline";

export interface RelatedDeps {
  members: readonly Member[];
  findIssues(input: { headline: string; text: string }): Promise<Issues>;
  searchRelated(input: { jurisdiction: "us" | "wi"; keywords: string[]; memberIds: string[] }): Promise<{ billId: string; title: string }[]>;
  rankRelated(input: { headline: string; text: string; candidates: { billId: string; title: string }[] }): Promise<RelatedPick[]>;
}

export type RelatedResult = { state: "related"; picks: RelatedPick[] } | { state: "none" } | { state: "error" };

export async function findRelated(page: Pick<Page, "title" | "text">, deps: RelatedDeps): Promise<RelatedResult> {
  const issues = await deps.findIssues({ headline: page.title, text: page.text });
  const jurisdiction = issues.jurisdiction === "US" ? "us" : issues.jurisdiction === "Wisconsin" ? "wi" : null;
  // Another state or no clear answer: nothing to search, and nothing is sent.
  if (!jurisdiction || issues.topics.length === 0) return { state: "none" };

  const memberIds =
    jurisdiction === "us"
      ? [...new Set(issues.lawmakers.flatMap((l) => matchMember(deps.members, { name: l.name, chamber: l.chamber === "Assembly" ? null : l.chamber, state: l.state }) ?? []))].slice(0, 3)
      : [];

  let candidates: { billId: string; title: string }[];
  try {
    candidates = await deps.searchRelated({ jurisdiction, keywords: issues.topics, memberIds });
  } catch (error) {
    console.error("Related-bill search failed", error);
    return { state: "error" };
  }
  const picks = await deps.rankRelated({ headline: page.title, text: page.text, candidates });
  return picks.length > 0 ? { state: "related", picks } : { state: "none" };
}
