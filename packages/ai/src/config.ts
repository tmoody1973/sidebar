// Prompts and limits. Remote Config overrides these at runtime; these defaults keep the app working offline.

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
}

export const DEFAULT_AI_CONFIG: AiConfig = {
  promptCheckCandidate:
    "You check whether references in a news article are pieces of legislation. Judge each REFERENCE on its own, " +
    "from its own SENTENCES and the headline and dateline. isBill: true only if that REFERENCE is a bill or resolution. " +
    "jurisdiction: 'US' for the U.S. Congress, 'Wisconsin' for the Wisconsin Legislature, " +
    "'other state' for any other state, 'unclear' if you cannot tell. " +
    "congressOrSession: the Congress number (for example 118) or the Wisconsin session start year (for example 2025) " +
    "only if the sentences or dateline state or clearly imply it; otherwise omit it.",
  promptTitleFit:
    // Decision rules tested in Chrome 2026-11-28 on single bills (right bill fits 6/6, wrong bill does not fit 9/9);
    // asked for numbered items since 2026-11-29 (plan 2026-11-29-batch-bill-checks).
    "A news article mentions bill numbers. For each ITEM, decide whether its OFFICIAL RECORD is the bill that item's SENTENCES describe. " +
    "Judge each ITEM on its own. " +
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
    "Read this news story. topics: 2 to 4 short search phrases (1 to 3 words each) naming the policy issues it covers, " +
    "in the words an official bill title would use. jurisdiction: 'US' if it is about the U.S. Congress or federal law, " +
    "'Wisconsin' if about the Wisconsin Legislature, 'other state' for another state, 'unclear' otherwise. " +
    "lawmakers: full names of members of Congress or state legislators named in the story. " +
    "Use only what the story says.",
  promptJudgeRelated:
    // One answer per numbered BILL; see judgeRelatedMany. Single-bill wording tested in Chrome 2026-11-28 on E1.
    "For each BILL below, does its title describe the same specific policy the STORY describes? Judge each BILL on its own. " +
    "'same policy' only if the title clearly names that policy. " +
    "'same broad area only' if it shares a general field (like finance) but is a different measure. 'different' otherwise.",
  summaryCharCutoff: 24000,
  cloudModelName: "gemini-3.5-flash-lite",
};
