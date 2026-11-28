// From article text to bill cards (spec 7.1 steps 2–5). Every model call and lookup is injected,
// so this file decides only the order and the gates. A miss is acceptable; a wrong match is not.

import type { CandidateCheck, TitleFit } from "@sidebar/ai";
import {
  displayNumber,
  findBillCandidates,
  formatBillId,
  isPlaceholder,
  parsePublishDate,
  resolveDefault,
  stageFromRecord,
  titleSharesKeyword,
  type BillRecord,
  type Candidate,
  type StageResult,
} from "@sidebar/core";

export interface Page {
  title: string;
  text: string;
  published?: string;
  dateline?: string;
}

export interface PipelineDeps {
  checkCandidate(input: { raw: string; snippet: string; dateline?: string }): Promise<CandidateCheck>;
  checkTitleFit(input: { snippet: string; officialTitle: string }): Promise<TitleFit>;
  lookupBill(billId: string): Promise<BillRecord>;
  online: boolean;
  now: Date;
}

export type CardResult =
  | { kind: "card"; record: BillRecord; stage: StageResult; assumed: boolean }
  | { kind: "lookup-error"; billId: string; label: string };

export type PipelineResult =
  | { state: "unreadable" }
  | { state: "empty" }
  | { state: "offline"; found: string[] }
  | { state: "results"; cards: CardResult[]; dropped: number };

const MIN_TEXT = 200;
const NAMED_ACT = /\b((?:[A-Z][A-Za-z'’-]+\s+){1,8}Act)\b/;
const isNotFound = (e: unknown) => String((e as { code?: unknown })?.code ?? "").endsWith("not-found");

type Attempt = { kind: "fit"; record: BillRecord } | { kind: "no-fit" } | { kind: "error" };

async function attempt(c: Candidate, congressOrSession: number, deps: PipelineDeps): Promise<Attempt> {
  let record: BillRecord;
  try {
    record = await deps.lookupBill(formatBillId({ jurisdiction: c.jurisdiction, congressOrSession, type: c.type, number: c.number }));
  } catch (error) {
    return isNotFound(error) ? { kind: "no-fit" } : { kind: "error" };
  }
  if (isPlaceholder(record)) return { kind: "no-fit" };
  const named = NAMED_ACT.exec(c.snippet)?.[1];
  if (named && !titleSharesKeyword(named, record.title)) return { kind: "no-fit" };
  const fit = await deps.checkTitleFit({ snippet: c.snippet, officialTitle: record.title });
  return fit === "fits" ? { kind: "fit", record } : { kind: "no-fit" };
}

function plausible(c: Candidate, n: number | null): n is number {
  if (n === null) return false;
  return c.jurisdiction === "us" ? n >= 93 && n <= 130 : n >= 1990 && n <= 2100 && n % 2 === 1;
}

export async function runPipeline(page: Page, deps: PipelineDeps): Promise<PipelineResult> {
  if (page.text.trim().length < MIN_TEXT) return { state: "unreadable" };
  const candidates = findBillCandidates(page.text);
  if (candidates.length === 0) return { state: "empty" };

  const defaults = resolveDefault(parsePublishDate(page), deps.now);
  const confirmed: { c: Candidate; stated: number | null }[] = [];
  let dropped = 0;

  for (const c of candidates) {
    const check = await deps.checkCandidate({ raw: c.raw, snippet: c.snippet, dateline: page.dateline });
    const expected = c.jurisdiction === "us" ? "US" : "Wisconsin";
    if (!check.isBill || check.jurisdiction !== expected) {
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
    let result = await attempt(c, first, deps);
    if (result.kind === "no-fit" && assumed) result = await attempt(c, first - (c.jurisdiction === "us" ? 1 : 2), deps);

    if (result.kind === "fit") cards.push({ kind: "card", record: result.record, stage: stageFromRecord(result.record), assumed });
    else if (result.kind === "error") cards.push({ kind: "lookup-error", billId: formatBillId({ jurisdiction: c.jurisdiction, congressOrSession: first, type: c.type, number: c.number }), label: displayNumber(c) });
    else dropped += 1;
  }
  return { state: "results", cards, dropped };
}
