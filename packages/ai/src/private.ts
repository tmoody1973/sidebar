// PRIVATE DOOR. Article text and personal data enter Sidebar's AI only here.
// Every model in this file is ONLY_ON_DEVICE, and every call goes through the guard.

import { getGenerativeModel, InferenceMode, Schema, type AI, type GenerativeModel } from "firebase/ai";
import { TEXT_IO } from "./guard";
import { runOnDevice } from "./run";
import { plainSchema } from "./schema";
import { getState } from "./state";
import type { Votes } from "@sidebar/core";

export type CandidateJurisdiction = "US" | "Wisconsin" | "other state" | "unclear";
/** The Congress or session is read from the sentences by code (statedSession), not by the model. */
export interface CandidateCheck {
  isBill: boolean;
  jurisdiction: CandidateJurisdiction;
}
export type TitleFit = "fits" | "does not fit" | "unsure";

const JURISDICTIONS: readonly CandidateJurisdiction[] = ["US", "Wisconsin", "other state", "unclear"];
const FITS: readonly TitleFit[] = ["fits", "does not fit", "unsure"];
const JUDGMENTS = ["same policy", "same broad area only", "different"] as const;

let issuesModel: GenerativeModel | null = null;
let aiRef: AI | null = null;

function onDeviceModel(ai: AI, responseConstraint: unknown): GenerativeModel {
  return getGenerativeModel(ai, {
    mode: InferenceMode.ONLY_ON_DEVICE,
    // plainSchema: Chrome must not see the SDK's "nullable" fields (see schema.ts).
    onDeviceParams: { createOptions: TEXT_IO, promptOptions: { responseConstraint: plainSchema(responseConstraint) } },
  } as Parameters<typeof getGenerativeModel>[1]);
}

export function createPrivateModels(ai: AI): void {
  aiRef = ai;
  issuesModel = onDeviceModel(
    ai,
    Schema.object({
      properties: {
        topics: Schema.array({ items: Schema.string() }),
        jurisdiction: Schema.enumString({ enum: [...JURISDICTIONS] }),
        // Names only: writing chamber and state for each person doubled this ask (2026-11-29, E1: 6.3–10 s with
        // them, 4.5–5.6 s without). Code finds chamber and state in the member list.
        lawmakers: Schema.array({ items: Schema.string() }),
      },
    }),
  );

}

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
    const model = onDeviceModel(aiRef!, Schema.object({ properties: Object.fromEntries(keys.map((k) => [k, Schema.enumString({ enum: [...order] })])) }));
    const parsed = parseJson(await runOnDevice(model, buildPrompt(open, order), `${task} (ask ${r + 1} of up to 3, answers rotated)`, "private"));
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

export async function checkCandidates(input: { items: { raw: string; snippet: string }[]; dateline?: string; headline?: string }): Promise<CandidateCheck[]> {
  const n = input.items.length;
  if (n === 0) return [];
  const { config } = getState();
  const model = onDeviceModel(aiRef!, Schema.object({ properties: { kinds: Schema.array({ items: Schema.enumString({ enum: [...KINDS] }), minItems: n, maxItems: n }) } }));
  const headline = input.headline ? `HEADLINE: ${input.headline.slice(0, 200)}\n` : "";
  const refs = input.items.map((c, k) => `REFERENCE ${k + 1}: ${c.raw}\nSENTENCES ${k + 1}:\n${c.snippet}`).join("\n\n");
  const prompt = `${config.promptCheckCandidate}\n\n${headline}DATELINE: ${input.dateline ?? "none"}\n\n${refs}\n\nAnswer with a list of kinds, one per REFERENCE, in order.`;
  const kinds = parseJson(await runOnDevice(model, prompt, "Check bill numbers in context", "private"))?.kinds;
  return input.items.map((_, k) => {
    const kind = Array.isArray(kinds) ? kinds[k] : undefined;
    return KINDS.includes(kind) ? KIND_TO_CHECK[kind as (typeof KINDS)[number]] : NOT_A_BILL;
  });
}

// The summary matters: titles like "DEFIANCE Act of 2025" say nothing about the subject (2026-11-28 test:
// title only -> unsure 3/3; with the summary's start -> fits 3/3, wrong bill -> does not fit 3/3).
const SUMMARY_CHARS = 600;

// One vote per bill, each in its own questions. Never several bills in one title-fit question: asked together,
// the model answered "fits" for all three C3 bills, including a drug-pricing act for a petroleum-reserve story
// (a wrong card); the same pairing asked alone was "does not fit" 3 of 3 (2026-11-29).
export async function checkTitleFits(items: { snippet: string; officialTitle: string; officialSummary?: string | null }[]): Promise<{ fit: TitleFit; votes: Votes }[]> {
  const { config } = getState();
  const out: { fit: TitleFit; votes: Votes }[] = [];
  for (const it of items) {
    const summary = it.officialSummary?.slice(0, SUMMARY_CHARS);
    const prompt = `${config.promptTitleFit}\n\nSENTENCES:\n${it.snippet}\n\nOFFICIAL TITLE: ${it.officialTitle}${summary ? `\nOFFICIAL SUMMARY (start): ${summary}` : ""}`;
    // A card is the last step before a reader sees a bill, so "fits" needs a majority of rotated asks.
    const [v] = await voteMany(FITS, 1, () => "fit", (_open, order) => `${prompt}\n\nAnswer with one of: ${order.join(" / ")}`, "Check the official title fits");
    out.push({ fit: v!.label ?? "unsure", votes: v!.votes });
  }
  return out;
}

// ---- Stories with no bill number (Phase 2.1). Code finds real bills; the model only reads the story and ranks.

export interface Lawmaker {
  name: string;
}
export interface Issues {
  topics: string[];
  jurisdiction: CandidateJurisdiction;
  lawmakers: Lawmaker[];
}

// ponytail: only the first 6,000 characters are read; stories state their subject early. Chunk if long reads miss topics.
const STORY_CHARS = 6000;
const RANK_STORY_CHARS = 2500;
// Same rule the server enforces: no quotes, colons or parentheses in a search term.
const TOPIC = /^[\p{L}\p{N}][\p{L}\p{N} '’-]{1,39}$/u;

function cleanTopics(raw: unknown): string[] {
  const out = new Set<string>();
  for (const t of Array.isArray(raw) ? raw : []) {
    const clean = String(t).replace(/[^\p{L}\p{N} '’-]/gu, "").replace(/\s+/g, " ").trim();
    if (TOPIC.test(clean)) out.add(clean);
  }
  return [...out].slice(0, 4);
}

function cleanLawmakers(raw: unknown): Lawmaker[] {
  return (Array.isArray(raw) ? raw : [])
    .filter((name): name is string => typeof name === "string" && name.trim().length > 0)
    .slice(0, 3)
    .map((name) => ({ name: name.trim() }));
}

export async function findIssues(input: { headline: string; text: string }): Promise<Issues> {
  const { config } = getState();
  const prompt = `${config.promptFindIssues}\n\nHEADLINE: ${input.headline.slice(0, 200)}\nSTORY:\n${input.text.slice(0, STORY_CHARS)}`;
  const parsed = parseJson(await runOnDevice(issuesModel!, prompt, "Find the story's topics", "private"));
  const jurisdiction = JURISDICTIONS.includes(parsed?.jurisdiction as CandidateJurisdiction) ? (parsed!.jurisdiction as CandidateJurisdiction) : "unclear";
  return { topics: cleanTopics(parsed?.topics), jurisdiction, lawmakers: cleanLawmakers(parsed?.lawmakers) };
}

// Decision-style: fixed answers, no free text; code writes the reasons (rule 4). All bills go in one question,
// because Chrome answers on-device prompts one at a time (measured 2026-11-29: 4 asks in a row 5.28 s, 4 at once
// 5.28 s) and each ask costs ~0.9 s before any text. Same vote per bill as before: two agreeing answers settle a
// bill; a third ask covers only the unsettled ones; no majority counts as "different" (a miss, never a wrong card).
export type RelatedJudgment = (typeof JUDGMENTS)[number];
type Judged = { judgment: RelatedJudgment; votes: Votes };

export async function judgeRelatedMany(input: { headline: string; text: string; titles: string[] }): Promise<Judged[]> {
  if (input.titles.length === 0) return [];
  const { config } = getState();
  const story = `HEADLINE: ${input.headline.slice(0, 200)}\nSTORY: ${input.text.slice(0, RANK_STORY_CHARS)}`;
  const results = await voteMany(JUDGMENTS, input.titles.length, (k) => `bill${k + 1}`, (open, order) => {
    const list = open.map((i, k) => `BILL ${k + 1}: ${input.titles[i]}`).join("\n");
    return `${config.promptJudgeRelated}\n\n${story}\n\n${list}\n\nFor each BILL, answer with one of: ${order.join(" / ")}`;
  }, "Judge related bills");
  return results.map((v) => ({ judgment: v.label ?? "different", votes: v.votes }));
}
