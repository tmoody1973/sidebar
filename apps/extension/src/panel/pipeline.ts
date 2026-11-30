// From article text to bill cards (spec 7.1 steps 2–5). Every model call and lookup is injected,
// so this file decides only the order and the gates. A miss is acceptable; a wrong match is not.

import type { CandidateCheck, TitleFit } from "@sidebar/ai";
import {
  displayNumber,
  hasKeywords,
  findBillCandidates,
  formatBillId,
  isPlaceholder,
  parsePublishDate,
  resolveDefault,
  statedSession,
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
import type { PageTarget } from "../page/types";

export interface Page {
  title: string;
  text: string;
  /** The tab's URL: the article's key in the panel (articleRows.ts). Nothing sends it. */
  url?: string;
  published?: string;
  dateline?: string;
  lang?: string;
  /** The tab and document the text was read from, and what was read. Only the highlights use them; nothing sends them. */
  target?: PageTarget;
  scope?: "selection" | "article";
}

export interface PipelineDeps {
  // checkCandidates asks about every number in one on-device question. checkTitleFits takes the list but votes
  // on each bill in its own questions (asked together, the model passed a wrong bill: C3, 2026-11-29).
  checkCandidates(input: { items: { raw: string; snippet: string }[]; dateline?: string; headline?: string }): Promise<CandidateCheck[]>;
  checkTitleFits(items: { snippet: string; officialTitle: string; officialSummary?: string | null }[]): Promise<{ fit: TitleFit; votes: Votes }[]>;
  lookupBill(billId: string): Promise<BillRecord>;
  online: boolean;
  now: Date;
}

export type CardResult =
  // quote: the article sentences that matched, or null when the page has no sentence there (a bill page's menus).
  // Private text: shown in the panel, never sent or copied (rule 2).
  | { kind: "card"; record: BillRecord; stage: StageResult; assumed: boolean; votes: Votes; quote: string | null; mention: string; language: SummaryLanguage }
  | { kind: "lookup-error"; billId: string; label: string };

export type PipelineResult =
  | { state: "unreadable" }
  | { state: "empty" }
  | { state: "offline"; found: string[] }
  | { state: "results"; cards: CardResult[]; dropped: number };

export const MIN_TEXT = 200;
const NAMED_ACT = /\b((?:[A-Z][A-Za-z'’-]+\s+){1,8}Act)\b/;
const isNotFound = (e: unknown) => String((e as { code?: unknown })?.code ?? "").endsWith("not-found");

type Attempt = { kind: "fit"; record: BillRecord; votes: Votes } | { kind: "no-fit" } | { kind: "error" };
type Looked = { kind: "record"; record: BillRecord } | { kind: "no-fit" } | { kind: "error" };

// One bill's official record, or why there is none to vote on. Gates that need no model run here.
async function lookUp(c: Candidate, congressOrSession: number, deps: PipelineDeps): Promise<Looked> {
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
  return { kind: "record", record };
}

function fitInput(c: Candidate, record: BillRecord) {
  const alsoKnownAs = (record.otherTitles ?? []).slice(0, 3);
  const officialTitle = alsoKnownAs.length ? `${record.title} (also known as: ${alsoKnownAs.join("; ")})` : record.title;
  return { snippet: c.snippet, officialTitle, officialSummary: record.summaryText?.slice(0, 600) ?? null };
}

// Title-fit votes for every record found. strict: a session that is a guess (the older-session retry, or a
// stated session that differs from the story's date). The model can call a same-numbered bill a fit with no
// evidence (B3: a 2023 truancy bill for a 2026 FoodShare story), so a guess also needs a shared topic word.
async function voteFits(rows: { c: Candidate; looked: Looked; strict: boolean }[], deps: PipelineDeps, headline: string): Promise<Attempt[]> {
  const found = rows.flatMap((r, i) => (r.looked.kind === "record" ? [{ i, c: r.c, record: r.looked.record, strict: r.strict }] : []));
  const fits = found.length > 0 ? await deps.checkTitleFits(found.map((f) => fitInput(f.c, f.record))) : [];
  const out: Attempt[] = rows.map((r) => (r.looked.kind === "error" ? { kind: "error" } : { kind: "no-fit" }));
  found.forEach(({ i, c, record, strict }, k) => {
    const { fit, votes } = fits[k]!;
    if (fit !== "fits") return;
    const recordText = [record.title, ...(record.otherTitles ?? []), record.summaryText?.slice(0, 600) ?? ""].join(" ");
    if (strict && !titleSharesKeyword(`${headline} ${c.snippet}`, recordText)) return;
    out[i] = { kind: "fit", record, votes };
  });
  return out;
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


export async function runPipeline(page: Page, deps: PipelineDeps): Promise<PipelineResult> {
  if (page.text.trim().length < MIN_TEXT) return { state: "unreadable" };
  const candidates = findBillCandidates(page.text);
  if (candidates.length === 0) return { state: "empty" };

  const defaults = resolveDefault(parsePublishDate(page), deps.now);
  const confirmed: { c: Candidate; stated: number | null }[] = [];
  let dropped = 0;

  const checks = await deps.checkCandidates({ items: candidates.map((c) => ({ raw: c.raw, snippet: c.snippet })), dateline: page.dateline, headline: page.title });
  candidates.forEach((candidate, i) => {
    const check = checks[i]!;
    const c = check.isBill ? matchJurisdiction(candidate, check.jurisdiction) : null;
    if (!c) {
      dropped += 1;
      return;
    }
    // The session comes from the sentences, read by code (statedSession); null uses the story's date.
    confirmed.push({ c, stated: statedSession(c.snippet, c.jurisdiction) });
  });

  if (!deps.online) return { state: "offline", found: confirmed.map(({ c }) => displayNumber(c)) };

  // Sessions to try for each bill, in order. assumed: the session came from the story's date, not its sentences.
  type Try = { session: number; strict: boolean; assumed: boolean };
  const plan = confirmed.map(({ c, stated }) => {
    const byDate = c.jurisdiction === "us" ? defaults.congress : defaults.wiSession;
    const previous = byDate - (c.jurisdiction === "us" ? 1 : 2);
    const tries: Try[] =
      stated === null
        ? [{ session: byDate, strict: false, assumed: true }, { session: previous, strict: true, assumed: true }]
        : stated === byDate
          ? [{ session: stated, strict: false, assumed: false }]
          : // The stated number may belong to a neighbouring bill: a guess, then the story's date.
            [{ session: stated, strict: true, assumed: false }, { session: byDate, strict: false, assumed: true }];
    return { c, tries };
  });

  const results: Attempt[] = [];
  const used: Try[] = [];
  for (let k = 0; k < 2; k++) {
    const open = plan.flatMap((p, i) => (p.tries[k] && (k === 0 || results[i]!.kind === "no-fit") ? [i] : []));
    if (open.length === 0) break;
    // Lookups one at a time: they are fast (~0.1 s cached) and keep bursts to Open States small.
    const rows: { c: Candidate; looked: Looked; strict: boolean }[] = [];
    for (const i of open) rows.push({ c: plan[i]!.c, looked: await lookUp(plan[i]!.c, plan[i]!.tries[k]!.session, deps), strict: plan[i]!.tries[k]!.strict });
    const voted = await voteFits(rows, deps, page.title);
    open.forEach((i, j) => {
      results[i] = voted[j]!;
      used[i] = plan[i]!.tries[k]!;
    });
  }

  const cards: CardResult[] = [];
  plan.forEach(({ c, tries }, i) => {
    const result = results[i]!;
    if (result.kind === "fit") cards.push({ kind: "card", record: result.record, stage: stageFromRecord(result.record), assumed: used[i]!.assumed, votes: result.votes, quote: storyQuote(c.quoteSnippet, c.raw), mention: c.raw, language: summaryLanguage(page.lang) });
    else if (result.kind === "error") cards.push({ kind: "lookup-error", billId: formatBillId({ jurisdiction: c.jurisdiction, congressOrSession: tries[0]!.session, type: c.type, number: c.number }), label: displayNumber(c) });
    else dropped += 1;
  });
  return { state: "results", cards, dropped };
}
