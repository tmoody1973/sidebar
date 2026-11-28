// Prompts and limits. Remote Config overrides these at runtime; these defaults keep the app working offline.

export interface AiConfig {
  promptCheckCandidate: string;
  promptTitleFit: string;
  promptSummaryCard: string;
  promptSummaryPage: string;
  promptFindIssues: string;
  promptRankRelated: string;
  summaryCharCutoff: number;
  cloudModelName: string;
}

export const DEFAULT_AI_CONFIG: AiConfig = {
  promptCheckCandidate:
    "You check whether a reference in a news article is a piece of legislation. " +
    "Answer only from the sentences given. isBill: true only if REFERENCE is a bill or resolution. " +
    "jurisdiction: 'US' for the U.S. Congress, 'Wisconsin' for the Wisconsin Legislature, " +
    "'other state' for any other state, 'unclear' if you cannot tell. " +
    "congressOrSession: the Congress number (for example 118) or the Wisconsin session start year (for example 2025) " +
    "only if the sentences or dateline state or clearly imply it; otherwise omit it.",
  promptTitleFit:
    // Tested in Chrome 2026-11-28, 3 runs each: right bill fits 6/6 (old wording 4/6), wrong bill does not fit 9/9.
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
  promptFindIssues:
    "Read this news story. topics: 2 to 4 short search phrases (1 to 3 words each) naming the policy issues it covers, " +
    "in the words an official bill title would use. jurisdiction: 'US' if it is about the U.S. Congress or federal law, " +
    "'Wisconsin' if about the Wisconsin Legislature, 'other state' for another state, 'unclear' otherwise. " +
    "lawmakers: members of Congress or state legislators named in the story, with chamber and two-letter state if stated. " +
    "Use only what the story says.",
  promptRankRelated:
    "A news story cites no bill number. From the numbered LIST of real bills, pick at most 3 that are about the same policy " +
    "the story discusses. Pick a bill only if its title clearly matches the story's subject; otherwise return an empty list. " +
    "For each pick give its number and a short neutral reason (under 20 words) naming what the story and the bill share. No opinions.",
  summaryCharCutoff: 24000,
  cloudModelName: "gemini-3.5-flash-lite",
};
