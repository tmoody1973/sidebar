// From article text to bill cards (spec 7.1 steps 2–5). Every model call and lookup is injected,
// so this file decides only the order and the gates. A miss is acceptable; a wrong match is not.

import type { CandidateCheck, TitleFit } from "@sidebar/ai";
import {
  displayNumber,
  hasKeywords,
  ordinal,
  findBillCandidates,
  formatBillId,
  isPlaceholder,
  parsePublishDate,
  resolveDefault,
  storyQuote,
  stageFromRecord,
  summaryLanguage,
  titleSharesKeyword,
  type BillRecord,
  type Candidate,
  type StageResult,
  type SummaryLanguage,
  type Votes,
} from "@sidebar/core";

export interface Page {
  title: string;
  text: string;
  published?: string;
  dateline?: string;
  lang?: string;
}

export interface PipelineDeps {
  checkCandidate(input: { raw: string; snippet: string; dateline?: string; headline?: string }): Promise<CandidateCheck>;
  checkTitleFit(input: { snippet: string; officialTitle: string; officialSummary?: string | null }): Promise<{ fit: TitleFit; votes: Votes }>;
  lookupBill(billId: string): Promise<BillRecord>;
  online: boolean;
  now: Date;
}

export type CardResult =
  // quote: the article sentences that matched, or null when the page has no sentence there (a bill page's menus).
  // Private text: shown in the panel, never sent or copied (rule 2).
  | { kind: "card"; record: BillRecord; stage: StageResult; assumed: boolean; votes: Votes; quote: string | null; language: SummaryLanguage }
  | { kind: "lookup-error"; billId: string; label: string };

export type PipelineResult =
  | { state: "unreadable" }
  | { state: "empty" }
  | { state: "offline"; found: string[] }
  | { state: "results"; cards: CardResult[]; dropped: number };

const MIN_TEXT = 200;
const NAMED_ACT = /\b((?:[A-Z][A-Za-z'’-]+\s+){1,8}Act)\b/;
const isNotFound = (e: unknown) => String((e as { code?: unknown })?.code ?? "").endsWith("not-found");

type Attempt = { kind: "fit"; record: BillRecord; votes: Votes } | { kind: "no-fit" } | { kind: "error" };

// strict: the older-session retry. The model can call a same-numbered bill a fit with no evidence (B3:
// a 2023 truancy bill for a 2026 FoodShare story), so that path also needs a shared topic word.
async function attempt(c: Candidate, congressOrSession: number, deps: PipelineDeps, headline: string, strict: boolean): Promise<Attempt> {
  let record: BillRecord;
  try {
    record = await deps.lookupBill(formatBillId({ jurisdiction: c.jurisdiction, congressOrSession, type: c.type, number: c.number }));
  } catch (error) {
    return isNotFound(error) ? { kind: "no-fit" } : { kind: "error" };
  }
  if (isPlaceholder(record)) return { kind: "no-fit" };
  const named = NAMED_ACT.exec(c.snippet)?.[1];
  // "The Act" alone has nothing to compare, so this gate only runs on a real name.
  const titles = [record.title, ...(record.otherTitles ?? [])];
  if (named && hasKeywords(named) && !titles.some((t) => titleSharesKeyword(named, t))) return { kind: "no-fit" };
  const alsoKnownAs = (record.otherTitles ?? []).slice(0, 3);
  const officialTitle = alsoKnownAs.length ? `${record.title} (also known as: ${alsoKnownAs.join("; ")})` : record.title;
  const { fit, votes } = await deps.checkTitleFit({ snippet: c.snippet, officialTitle, officialSummary: record.summaryText?.slice(0, 600) ?? null });
  if (fit !== "fits") return { kind: "no-fit" };
  const recordText = [...titles, record.summaryText?.slice(0, 600) ?? ""].join(" ");
  if (strict && !titleSharesKeyword(`${headline} ${c.snippet}`, recordText)) return { kind: "no-fit" };
  return { kind: "fit", record, votes };
}

// "Senate Bill 761" is used for Congress and Wisconsin alike; the on-device check decides which.
const FEDERAL_FORM: Partial<Record<Candidate["type"], Candidate["type"]>> = { sb: "s", sjr: "sjres" };

function matchJurisdiction(c: Candidate, said: CandidateCheck["jurisdiction"]): Candidate | null {
  if (said === "US" && c.jurisdiction === "us") return c;
  if (said === "Wisconsin" && c.jurisdiction === "wi") return c;
  const federalType = FEDERAL_FORM[c.type];
  if (said === "US" && c.ambiguous && federalType) return { ...c, jurisdiction: "us", type: federalType };
  return null;
}

// A Congress or session the model names is trusted only if the sentences actually say it.
function plausible(c: Candidate, n: number | null): n is number {
  if (n === null) return false;
  if (c.jurisdiction === "us") return n >= 93 && n <= 130 && c.snippet.includes(ordinal(n));
  return n >= 1990 && n <= 2100 && n % 2 === 1 && c.snippet.includes(String(n));
}

export async function runPipeline(page: Page, deps: PipelineDeps): Promise<PipelineResult> {
  if (page.text.trim().length < MIN_TEXT) return { state: "unreadable" };
  const candidates = findBillCandidates(page.text);
  if (candidates.length === 0) return { state: "empty" };

  const defaults = resolveDefault(parsePublishDate(page), deps.now);
  const confirmed: { c: Candidate; stated: number | null }[] = [];
  let dropped = 0;

  for (const candidate of candidates) {
    const check = await deps.checkCandidate({ raw: candidate.raw, snippet: candidate.snippet, dateline: page.dateline, headline: page.title });
    const c = check.isBill ? matchJurisdiction(candidate, check.jurisdiction) : null;
    if (!c) {
      dropped += 1;
      continue;
    }
    confirmed.push({ c, stated: plausible(c, check.congressOrSession) ? check.congressOrSession : null });
  }

  if (!deps.online) return { state: "offline", found: confirmed.map(({ c }) => displayNumber(c)) };

  const cards: CardResult[] = [];
  for (const { c, stated } of confirmed) {
    const assumed = stated === null;
    const first = stated ?? (c.jurisdiction === "us" ? defaults.congress : defaults.wiSession);
    let result = await attempt(c, first, deps, page.title, false);
    if (result.kind === "no-fit" && assumed) result = await attempt(c, first - (c.jurisdiction === "us" ? 1 : 2), deps, page.title, true);

    if (result.kind === "fit") cards.push({ kind: "card", record: result.record, stage: stageFromRecord(result.record), assumed, votes: result.votes, quote: storyQuote(c.quoteSnippet, c.raw), language: summaryLanguage(page.lang) });
    else if (result.kind === "error") cards.push({ kind: "lookup-error", billId: formatBillId({ jurisdiction: c.jurisdiction, congressOrSession: first, type: c.type, number: c.number }), label: displayNumber(c) });
    else dropped += 1;
  }
  return { state: "results", cards, dropped };
}
