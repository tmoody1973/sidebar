// READER ENGINE. Builds the prompts, parses the answers and runs the votes for reading an article, and reaches
// no model at all: its only way to one is the `ask` it is given. The private door (private.ts) hands it an
// on-device ask; a separately guarded door may hand it another. Same prompts, parsing and voting either way.

import { Schema } from "firebase/ai";
import { POLICY_AREAS, type Votes } from "@sidebar/core";
import { getState } from "./state";

/** Sends one prompt with its answer format and ledger task name; returns the model's raw text. */
export type Ask = (input: { prompt: string; schema: unknown; task: string }) => Promise<string>;

export type CandidateJurisdiction = "US" | "Wisconsin" | "other state" | "unclear";
/** The Congress or session is read from the sentences by code (statedSession), not by the model. */
export interface CandidateCheck {
  isBill: boolean;
  jurisdiction: CandidateJurisdiction;
}
export type TitleFit = "fits" | "does not fit" | "unsure";
export interface Lawmaker {
  name: string;
}
export interface Issues {
  topics: string[];
  billTerms: string[];
  jurisdiction: CandidateJurisdiction;
  lawmakers: Lawmaker[];
  /** 0 to 2 official Congress.gov policy areas, each exactly one of POLICY_AREAS. */
  policyAreas: string[];
}

const JURISDICTIONS: readonly CandidateJurisdiction[] = ["US", "Wisconsin", "other state", "unclear"];
const FITS: readonly TitleFit[] = ["fits", "does not fit", "unsure"];
const JUDGMENTS = ["same policy", "same broad area only", "different"] as const;
export type RelatedJudgment = (typeof JUDGMENTS)[number];
type Judged = { judgment: RelatedJudgment; votes: Votes };
type TitleFitItem = { snippet: string; officialTitle: string; officialSummary?: string | null };

export interface Reader {
  checkCandidates(input: { items: { raw: string; snippet: string }[]; dateline?: string; headline?: string }): Promise<CandidateCheck[]>;
  checkTitleFits(items: TitleFitItem[]): Promise<{ fit: TitleFit; votes: Votes }[]>;
  findIssues(input: { headline: string; text: string }): Promise<Issues>;
  judgeRelatedMany(input: { headline: string; text: string; titles: string[] }): Promise<Judged[]>;
}

const ISSUES_SCHEMA = Schema.object({
  properties: {
    topics: Schema.array({ items: Schema.string() }),
    billTerms: Schema.array({ items: Schema.string() }),
    jurisdiction: Schema.enumString({ enum: [...JURISDICTIONS] }),
    // Names only: writing chamber and state for each person doubled this ask (2026-11-29, E1: 6.3–10 s with
    // them, 4.5–5.6 s without). Code finds chamber and state in the member list.
    lawmakers: Schema.array({ items: Schema.string() }),
    policyAreas: Schema.array({ items: Schema.enumString({ enum: [...POLICY_AREAS] }) }),
  },
});

function parseJson(text: string): Record<string, unknown> | null {
  try {
    const value: unknown = JSON.parse(text);
    return value && typeof value === "object" ? (value as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

// Voting, after AnyJev's L0 (Nokia Applied Research): ask with the answer order rotated so no answer is favoured
// by position. Two agreeing answers settle it; otherwise a third breaks the tie. No majority returns null.
// Chrome's Prompt API exposes no probabilities, so the vote share is the only confidence we can read.
function rotate<T>(xs: readonly T[], r: number): T[] {
  const k = r % xs.length;
  return [...xs.slice(k), ...xs.slice(0, k)];
}

// One vote per item, all items in each ask. Two agreeing answers settle an item; a third ask covers only the
// unsettled ones; no majority returns null. keyFor names each open item's answer field (bill1, bill2, ...).
async function voteMany<L extends string>(
  ask: Ask,
  labels: readonly L[],
  count: number,
  keyFor: (k: number) => string,
  buildPrompt: (open: number[], order: readonly L[]) => string,
  task: string,
): Promise<{ label: L | null; votes: Votes }[]> {
  const answers: (L | null)[][] = Array.from({ length: count }, () => []);
  const settled = (a: (L | null)[]) => a.length >= 2 && a[0] != null && a[0] === a[1];
  for (let r = 0; r < 3; r++) {
    const open = answers.map((_, i) => i).filter((i) => r < 2 || !settled(answers[i]!));
    if (open.length === 0) break;
    const order = rotate(labels, r);
    const keys = open.map((_, k) => keyFor(k));
    const schema = Schema.object({ properties: Object.fromEntries(keys.map((k) => [k, Schema.enumString({ enum: [...order] })])) });
    const parsed = parseJson(await ask({ prompt: buildPrompt(open, order), schema, task: `${task} (ask ${r + 1} of up to 3, answers rotated)` }));
    open.forEach((i, k) => {
      const a = parsed?.[keys[k]!];
      answers[i]!.push(labels.includes(a as L) ? (a as L) : null);
    });
  }
  return answers.map((a) => {
    const winner = labels.find((l) => a.filter((x) => x === l).length >= 2) ?? null;
    return { label: winner, votes: { agree: winner ? a.filter((x) => x === winner).length : 1, asked: a.length } };
  });
}

// One ask for every number in the story: Chrome answers on-device prompts one at a time and each costs ~0.9 s
// before any text (2026-11-29), so five numbers asked one by one took ~10.5 s. Each reference keeps its own
// sentences; the headline and dateline are given once. The headline often names the state when the sentences
// do not (B1: "AB 722" alone read as "other state").
// One list of kinds, one per reference, in order. Probes on B2 (5 refs, 2026-11-29): this list 2.7–2.8 s and AB 38
// read as Wisconsin 3/3; a numbered field per reference 3.7 s but AB 38 read as "not a bill" 3/3; an object with
// isBill, jurisdiction and session per reference 7.1–7.3 s.
const KINDS = ["US bill", "Wisconsin bill", "other state bill", "not a bill", "unclear"] as const;
const KIND_TO_CHECK: Record<(typeof KINDS)[number], CandidateCheck> = {
  "US bill": { isBill: true, jurisdiction: "US" },
  "Wisconsin bill": { isBill: true, jurisdiction: "Wisconsin" },
  "other state bill": { isBill: true, jurisdiction: "other state" },
  "not a bill": { isBill: false, jurisdiction: "unclear" },
  unclear: { isBill: true, jurisdiction: "unclear" },
};
const NOT_A_BILL: CandidateCheck = { isBill: false, jurisdiction: "unclear" };

// The summary matters: titles like "DEFIANCE Act of 2025" say nothing about the subject (2026-11-28 test:
// title only -> unsure 3/3; with the summary's start -> fits 3/3, wrong bill -> does not fit 3/3).
const SUMMARY_CHARS = 600;

// Numbered title-fit wording for fitsPerAsk "all", adapted from commit a4c433a (reverted in a764879 for the
// on-device path, decision 014: the model let one bill's answer colour the others). Only the later cloud path
// uses it; the on-device path keeps one bill per question. Labels follow judgeRelatedMany's tested pattern:
// "BILL k" in the prompt, answer field billk, and the closing line states the pairing.
const PROMPT_TITLE_FIT_ALL =
  "A news article mentions bill numbers. For each BILL, decide whether its OFFICIAL TITLE (and OFFICIAL SUMMARY, when given) " +
  "is the bill that BILL's SENTENCES describe. Judge each BILL on its own. " +
  "Answer 'fits' if the official record's subject matches what the sentences say the bill does or is about. " +
  "Answer 'does not fit' if the official record is about a different subject. " +
  "Answer 'unsure' only if the sentences say nothing about the bill's subject.";

// ponytail: only the first 6,000 characters are read; stories state their subject early. Chunk if long reads miss topics.
const STORY_CHARS = 6000;
const RANK_STORY_CHARS = 2500;
// Same rule the server enforces: no quotes, colons or parentheses in a search term.
const TOPIC = /^[\p{L}\p{N}][\p{L}\p{N} '’-]{1,39}$/u;

function cleanTopics(raw: unknown, max = 3): string[] {
  const out = new Set<string>();
  for (const t of Array.isArray(raw) ? raw : []) {
    if (typeof t !== "string") continue; // only text is a phrase: String(null) or String({}) would become search words
    // A hyphen inside a word stays one (U+2010 and U+2011 become "-"): deleting it would join "Ocasio‑Cortez" into a
    // word no name check sees. Every other dash is punctuation and becomes a space ("rent — costs", "rent—costs"), and
    // so does a "-" that is not between letters or numbers: "-costs" in a search query can mean "exclude costs".
    const clean = t
      .replace(/(?<=[\p{L}\p{N}])[\u2010\u2011](?=[\p{L}\p{N}])/gu, "-")
      .replace(/[\u2010-\u2015\u2212]/g, " ")
      .replace(/(?<![\p{L}\p{N}])-+|-+(?![\p{L}\p{N}])/gu, " ")
      .replace(/[^\p{L}\p{N} '’-]/gu, "")
      .replace(/\s+/g, " ")
      .trim();
    if (TOPIC.test(clean)) out.add(clean);
  }
  return [...out].slice(0, max);
}

// Up to ten: every name kept is blocked from the search words (the panel sends at most three member IDs).
const MAX_LAWMAKERS = 10;
// Only exact official names survive; a repeat or a third is dropped. The model never supplies a category of its own.
function cleanAreas(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  return [...new Set(raw.filter((a): a is string => typeof a === "string" && POLICY_AREAS.includes(a)))].slice(0, 2);
}

function cleanLawmakers(raw: unknown): Lawmaker[] {
  return (Array.isArray(raw) ? raw : [])
    .filter((name): name is string => typeof name === "string" && name.trim().length > 0)
    .slice(0, MAX_LAWMAKERS)
    .map((name) => ({ name: name.trim() }));
}

const billKey = (k: number) => `bill${k + 1}`;

export function makeReader(ask: Ask, opts: { fitsPerAsk: "one" | "all" }): Reader {
  async function checkCandidates(input: { items: { raw: string; snippet: string }[]; dateline?: string; headline?: string }): Promise<CandidateCheck[]> {
    const n = input.items.length;
    if (n === 0) return [];
    const { config } = getState();
    const schema = Schema.object({ properties: { kinds: Schema.array({ items: Schema.enumString({ enum: [...KINDS] }), minItems: n, maxItems: n }) } });
    const headline = input.headline ? `HEADLINE: ${input.headline.slice(0, 200)}\n` : "";
    const refs = input.items.map((c, k) => `REFERENCE ${k + 1}: ${c.raw}\nSENTENCES ${k + 1}:\n${c.snippet}`).join("\n\n");
    const prompt = `${config.promptCheckCandidate}\n\n${headline}DATELINE: ${input.dateline ?? "none"}\n\n${refs}\n\nAnswer with a list of kinds, one per REFERENCE, in order.`;
    const kinds = parseJson(await ask({ prompt, schema, task: "Check bill numbers in context" }))?.kinds;
    return input.items.map((_, k) => {
      const kind = Array.isArray(kinds) ? kinds[k] : undefined;
      return KINDS.includes(kind) ? KIND_TO_CHECK[kind as (typeof KINDS)[number]] : NOT_A_BILL;
    });
  }

  // "one": one vote per bill, each in its own questions. Never several bills in one title-fit question on the
  // device: asked together, the model answered "fits" for all three C3 bills, including a drug-pricing act for a
  // petroleum-reserve story (a wrong card); the same pairing asked alone was "does not fit" 3 of 3 (2026-11-29).
  async function checkTitleFitsOne(items: TitleFitItem[]): Promise<{ fit: TitleFit; votes: Votes }[]> {
    const { config } = getState();
    const out: { fit: TitleFit; votes: Votes }[] = [];
    for (const it of items) {
      const summary = it.officialSummary?.slice(0, SUMMARY_CHARS);
      const prompt = `${config.promptTitleFit}\n\nSENTENCES:\n${it.snippet}\n\nOFFICIAL TITLE: ${it.officialTitle}${summary ? `\nOFFICIAL SUMMARY (start): ${summary}` : ""}`;
      // A card is the last step before a reader sees a bill, so "fits" needs a majority of rotated asks.
      const [v] = await voteMany(ask, FITS, 1, () => "fit", (_open, order) => `${prompt}\n\nAnswer with one of: ${order.join(" / ")}`, "Check the official title fits");
      out.push({ fit: v!.label ?? "unsure", votes: v!.votes });
    }
    return out;
  }

  // "all": every open bill in each round's one question, numbered BILL 1, BILL 2, ... with answers bill1, bill2, ...
  async function checkTitleFitsAll(items: TitleFitItem[]): Promise<{ fit: TitleFit; votes: Votes }[]> {
    const block = (i: number, k: number) => {
      const it = items[i]!;
      const summary = it.officialSummary?.slice(0, SUMMARY_CHARS);
      return `BILL ${k + 1}\nSENTENCES ${k + 1}:\n${it.snippet}\nOFFICIAL TITLE ${k + 1}: ${it.officialTitle}${summary ? `\nOFFICIAL SUMMARY ${k + 1} (start): ${summary}` : ""}`;
    };
    const pairing = (open: number[]) => open.map((_, k) => `${billKey(k)} is for BILL ${k + 1}`).join(", ");
    const prompt = (open: number[], order: readonly TitleFit[]) =>
      `${PROMPT_TITLE_FIT_ALL}\n\n${open.map(block).join("\n\n")}\n\nAnswer once per BILL: ${pairing(open)}.\nFor each BILL, answer with one of: ${order.join(" / ")}`;
    const results = await voteMany(ask, FITS, items.length, billKey, prompt, "Check the official titles fit");
    return results.map((v) => ({ fit: v.label ?? "unsure", votes: v.votes }));
  }

  // ---- Stories with no bill number (Phase 2.1). Code finds real bills; the model only reads the story and ranks.
  async function findIssues(input: { headline: string; text: string }): Promise<Issues> {
    const { config } = getState();
    const prompt = `${config.promptFindIssues}\n\nHEADLINE: ${input.headline.slice(0, 200)}\nSTORY:\n${input.text.slice(0, STORY_CHARS)}`;
    const parsed = parseJson(await ask({ prompt, schema: ISSUES_SCHEMA, task: "Find the story's topics" }));
    const jurisdiction = JURISDICTIONS.includes(parsed?.jurisdiction as CandidateJurisdiction) ? (parsed!.jurisdiction as CandidateJurisdiction) : "unclear";
    return { topics: cleanTopics(parsed?.topics), billTerms: cleanTopics(parsed?.billTerms), jurisdiction, lawmakers: cleanLawmakers(parsed?.lawmakers), policyAreas: cleanAreas(parsed?.policyAreas) };
  }

  // Decision-style: fixed answers, no free text; code writes the reasons (rule 4). One question per list of up to four
  // bills (the panel sends one list after another), because Chrome answers on-device prompts one at a time (measured
  // 2026-11-29: 4 asks in a row 5.28 s, 4 at once 5.28 s) and each ask costs ~0.9 s before any text. Same vote per bill
  // as before: two agreeing answers settle a bill; a third ask covers only the unsettled ones; no majority counts as
  // "different" (a miss, never a wrong card).
  async function judgeRelatedMany(input: { headline: string; text: string; titles: string[] }): Promise<Judged[]> {
    if (input.titles.length === 0) return [];
    const { config } = getState();
    const story = `HEADLINE: ${input.headline.slice(0, 200)}\nSTORY: ${input.text.slice(0, RANK_STORY_CHARS)}`;
    const results = await voteMany(ask, JUDGMENTS, input.titles.length, (k) => `bill${k + 1}`, (open, order) => {
      const list = open.map((i, k) => `BILL ${k + 1}: ${input.titles[i]}`).join("\n");
      return `${config.promptJudgeRelated}\n\n${story}\n\n${list}\n\nFor each BILL, answer with one of: ${order.join(" / ")}`;
    }, "Judge related bills");
    return results.map((v) => ({ judgment: v.label ?? "different", votes: v.votes }));
  }

  return { checkCandidates, checkTitleFits: opts.fitsPerAsk === "all" ? checkTitleFitsAll : checkTitleFitsOne, findIssues, judgeRelatedMany };
}
