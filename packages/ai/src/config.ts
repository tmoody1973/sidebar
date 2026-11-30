// Prompts and limits. Remote Config overrides these at runtime; these defaults keep the app working offline.

import { POLICY_AREAS } from "@sidebar/core";

export interface AiConfig {
  promptCheckCandidate: string;
  promptTitleFit: string;
  promptSummaryCard: string;
  promptSummaryPage: string;
  /** Added to a summary prompt when the article is not in English; {language} is replaced. */
  promptSummaryLanguage: string;
  promptFindIssues: string;
  promptJudgeRelated: string;
  summaryCharCutoff: number;
  cloudModelName: string;
  /** Cloud model for reading an article after the reader approves (consented.ts). */
  cloudReadModelName: string;
}

export const DEFAULT_AI_CONFIG: AiConfig = {
  promptCheckCandidate:
    // Kinds list probed in Chrome 2026-11-29 on B2 (see checkCandidates).
    "You check whether references in a news article are pieces of legislation. Judge each REFERENCE on its own, " +
    "from its own SENTENCES and the headline and dateline. For each REFERENCE: 'US bill' if it is a bill or resolution of the U.S. Congress, " +
    "'Wisconsin bill' for the Wisconsin Legislature, 'other state bill' for any other state, 'not a bill' if it is not legislation, " +
    "'unclear' if you cannot tell.",
  promptTitleFit:
    // One bill per question (see checkTitleFits). Tested in Chrome 2026-11-28, 3 runs each: right bill fits 6/6
    // (old wording 4/6), wrong bill does not fit 9/9.
    "A news article mentions a bill number. Decide whether the OFFICIAL RECORD found for that number is the bill the SENTENCES describe. " +
    "Answer 'fits' if the record's subject matches what the sentences say the bill does or is about. " +
    "Answer 'does not fit' if the record is about a different subject. " +
    "Answer 'unsure' only if the sentences say nothing about the bill's subject.",
  promptSummaryCard:
    "Rewrite this official bill summary as two short plain-language sentences for a general reader. " +
    "Say only what the summary says. No opinions, no predictions.",
  promptSummaryPage:
    "Rewrite this official bill summary in plain language for a general reader, in at most five short sentences. " +
    "Say only what the summary says. No opinions, no predictions.",
  promptSummaryLanguage: "Write the answer in {language}.",
  promptFindIssues:
    "Read this news story. topics: 2 to 3 short search phrases (1 to 3 words each) naming the policy issues it covers, " +
    "in the story's own words. billTerms: 2 to 3 short phrases (1 to 4 words each) that a legislature would use in the " +
    "official title of a bill on those issues. jurisdiction: 'US' if it is about the U.S. Congress or federal law, " +
    "'Wisconsin' if about the Wisconsin Legislature, 'other state' for another state, 'unclear' otherwise. " +
    "lawmakers: full names of members of Congress or state legislators named in the story. " +
    "For topics, jurisdiction and lawmakers use only what the story says." +
    // The official Congress.gov policy areas, built from the one list the search accepts (never retyped here).
    ` policyAreas: up to 2 of the listed policy areas that the story is about; none if no listed area fits. Listed policy areas: ${POLICY_AREAS.join("; ")}.`,
  promptJudgeRelated:
    // One answer per numbered BILL; see judgeRelatedMany. Single-bill wording tested in Chrome 2026-11-28 on E1.
    "For each BILL below, does its title describe the same specific policy the STORY describes? Judge each BILL on its own. " +
    "'same policy' only if the title clearly names that policy. " +
    "'same broad area only' if it shares a general field (like finance) but is a different measure. 'different' otherwise.",
  summaryCharCutoff: 24000,
  cloudModelName: "gemini-3.5-flash-lite",
  cloudReadModelName: "gemini-3.5-flash-lite",
};
