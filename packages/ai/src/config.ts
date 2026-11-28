// Prompts and limits. Remote Config overrides these at runtime; these defaults keep the app working offline.

export interface AiConfig {
  promptCheckCandidate: string;
  promptTitleFit: string;
  promptSummaryCard: string;
  promptSummaryPage: string;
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
    "Do the SENTENCES and the OFFICIAL RECORD describe the same bill? Use the title and, when given, the start of the official summary. " +
    "Answer 'fits' only if they clearly match, 'does not fit' if they clearly differ, otherwise 'unsure'.",
  promptSummaryCard:
    "Rewrite this official bill summary as two short plain-language sentences for a general reader. " +
    "Say only what the summary says. No opinions, no predictions.",
  promptSummaryPage:
    "Rewrite this official bill summary in plain language for a general reader, in at most five short sentences. " +
    "Say only what the summary says. No opinions, no predictions.",
  summaryCharCutoff: 24000,
  cloudModelName: "gemini-3.5-flash-lite",
};
