// PRIVATE DOOR. Article text and personal data enter Sidebar's AI only here.
// Every model in this file is ONLY_ON_DEVICE, and every call goes through the guard.

import { getGenerativeModel, InferenceMode, Schema, type AI, type GenerativeModel } from "firebase/ai";
import { TEXT_IO } from "./guard";
import { runOnDevice } from "./run";
import { getState } from "./state";
import type { Votes } from "@sidebar/core";

export type CandidateJurisdiction = "US" | "Wisconsin" | "other state" | "unclear";
export interface CandidateCheck {
  isBill: boolean;
  jurisdiction: CandidateJurisdiction;
  congressOrSession: number | null;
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
    onDeviceParams: { createOptions: TEXT_IO, promptOptions: { responseConstraint } },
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

async function vote<L extends string>(labels: readonly L[], key: string, prompt: string, task: string): Promise<{ label: L | null } & Votes> {
  const answers: (L | null)[] = [];
  for (let r = 0; r < 3; r++) {
    const order = rotate(labels, r);
    const model = onDeviceModel(aiRef!, Schema.object({ properties: { [key]: Schema.enumString({ enum: order }) } }));
    const raw = parseJson(await runOnDevice(model, `${prompt}\n\nAnswer with one of: ${order.join(" / ")}`, `${task} (ask ${r + 1} of up to 3, answers rotated)`, "private"))?.[key];
    answers.push(labels.includes(raw as L) ? (raw as L) : null);
    if (r === 1 && answers[0] != null && answers[0] === answers[1]) return { label: answers[0], agree: 2, asked: 2 };
  }
  const winner = labels.find((l) => answers.filter((a) => a === l).length >= 2) ?? null;
  return { label: winner, agree: winner ? answers.filter((a) => a === winner).length : 1, asked: 3 };
}

// One ask for every number in the story: Chrome answers on-device prompts one at a time and each costs ~0.9 s
// before any text (2026-11-29), so five numbers asked one by one took ~10.5 s. Each reference keeps its own
// sentences; the headline and dateline are given once. The headline often names the state when the sentences
// do not (B1: "AB 722" alone read as "other state").
const CANDIDATE_SCHEMA = Schema.object({
  properties: {
    isBill: Schema.boolean(),
    jurisdiction: Schema.enumString({ enum: [...JURISDICTIONS] }),
    congressOrSession: Schema.integer(),
  },
  optionalProperties: ["congressOrSession"],
});
const NOT_A_BILL: CandidateCheck = { isBill: false, jurisdiction: "unclear", congressOrSession: null };

function toCandidateCheck(raw: unknown): CandidateCheck {
  const parsed = raw as { isBill?: unknown; jurisdiction?: unknown; congressOrSession?: unknown } | null | undefined;
  if (!parsed || typeof parsed.isBill !== "boolean" || !JURISDICTIONS.includes(parsed.jurisdiction as CandidateJurisdiction)) return NOT_A_BILL;
  const n = parsed.congressOrSession;
  return {
    isBill: parsed.isBill,
    jurisdiction: parsed.jurisdiction as CandidateJurisdiction,
    congressOrSession: typeof n === "number" && Number.isInteger(n) && n > 0 ? n : null,
  };
}

export async function checkCandidates(input: { items: { raw: string; snippet: string }[]; dateline?: string; headline?: string }): Promise<CandidateCheck[]> {
  if (input.items.length === 0) return [];
  const { config } = getState();
  const keys = input.items.map((_, k) => `ref${k + 1}`);
  const model = onDeviceModel(aiRef!, Schema.object({ properties: Object.fromEntries(keys.map((k) => [k, CANDIDATE_SCHEMA])) }));
  const headline = input.headline ? `HEADLINE: ${input.headline.slice(0, 200)}\n` : "";
  const refs = input.items.map((c, k) => `REFERENCE ${k + 1}: ${c.raw}\nSENTENCES ${k + 1}:\n${c.snippet}`).join("\n\n");
  const prompt = `${config.promptCheckCandidate}\n\n${headline}DATELINE: ${input.dateline ?? "none"}\n\n${refs}\n\nAnswer for each REFERENCE as ref1, ref2 and so on.`;
  const parsed = parseJson(await runOnDevice(model, prompt, "Check bill numbers in context", "private"));
  return keys.map((k) => toCandidateCheck(parsed?.[k]));
}

// The summary matters: titles like "DEFIANCE Act of 2025" say nothing about the subject (2026-11-28 test:
// title only -> unsure 3/3; with the summary's start -> fits 3/3, wrong bill -> does not fit 3/3).
const SUMMARY_CHARS = 600;

export async function checkTitleFit(input: { snippet: string; officialTitle: string; officialSummary?: string | null }): Promise<{ fit: TitleFit } & { votes: Votes }> {
  const { config } = getState();
  const summary = input.officialSummary?.slice(0, SUMMARY_CHARS);
  const prompt = `${config.promptTitleFit}\n\nSENTENCES:\n${input.snippet}\n\nOFFICIAL TITLE: ${input.officialTitle}${summary ? `\nOFFICIAL SUMMARY (start): ${summary}` : ""}`;
  // A card is the last step before a reader sees a bill, so "fits" needs a majority of rotated asks.
  const v = await vote(FITS, "fit", prompt, "Check the official title fits");
  return { fit: v.label ?? "unsure", votes: { agree: v.agree, asked: v.asked } };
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

const settled = (a: (RelatedJudgment | null)[]) => a.length >= 2 && a[0] != null && a[0] === a[1];

function tally(a: (RelatedJudgment | null)[]): Judged {
  const winner = JUDGMENTS.find((l) => a.filter((x) => x === l).length >= 2) ?? null;
  return { judgment: winner ?? "different", votes: { agree: winner ? a.filter((x) => x === winner).length : 1, asked: a.length } };
}

export async function judgeRelatedMany(input: { headline: string; text: string; titles: string[] }): Promise<Judged[]> {
  const { config } = getState();
  const story = `HEADLINE: ${input.headline.slice(0, 200)}\nSTORY: ${input.text.slice(0, RANK_STORY_CHARS)}`;
  const answers: (RelatedJudgment | null)[][] = input.titles.map(() => []);
  for (let r = 0; r < 3; r++) {
    const open = input.titles.map((_, i) => i).filter((i) => r < 2 || !settled(answers[i]!));
    if (open.length === 0) break;
    const order = rotate(JUDGMENTS, r);
    const keys = open.map((_, k) => `bill${k + 1}`);
    const model = onDeviceModel(aiRef!, Schema.object({ properties: Object.fromEntries(keys.map((k) => [k, Schema.enumString({ enum: [...order] })])) }));
    const list = open.map((i, k) => `BILL ${k + 1}: ${input.titles[i]}`).join("\n");
    const prompt = `${config.promptJudgeRelated}\n\n${story}\n\n${list}\n\nFor each BILL, answer with one of: ${order.join(" / ")}`;
    const parsed = parseJson(await runOnDevice(model, prompt, `Judge related bills (ask ${r + 1} of up to 3, answers rotated)`, "private"));
    open.forEach((i, k) => {
      const a = parsed?.[keys[k]!];
      answers[i]!.push(JUDGMENTS.includes(a as RelatedJudgment) ? (a as RelatedJudgment) : null);
    });
  }
  return answers.map(tally);
}
