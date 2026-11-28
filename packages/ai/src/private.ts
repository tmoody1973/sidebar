// PRIVATE DOOR. Article text and personal data enter Sidebar's AI only here.
// Every model in this file is ONLY_ON_DEVICE, and every call goes through the guard.

import { getGenerativeModel, InferenceMode, Schema, type AI, type GenerativeModel } from "firebase/ai";
import { TEXT_IO } from "./guard";
import { runOnDevice } from "./run";
import { getState } from "./state";

export type CandidateJurisdiction = "US" | "Wisconsin" | "other state" | "unclear";
export interface CandidateCheck {
  isBill: boolean;
  jurisdiction: CandidateJurisdiction;
  congressOrSession: number | null;
}
export type TitleFit = "fits" | "does not fit" | "unsure";

const JURISDICTIONS: readonly CandidateJurisdiction[] = ["US", "Wisconsin", "other state", "unclear"];
const FITS: readonly TitleFit[] = ["fits", "does not fit", "unsure"];
const CHAMBERS = ["House", "Senate", "Assembly"] as const;
const JUDGMENTS = ["same policy", "same broad area only", "different"] as const;

let candidateModel: GenerativeModel | null = null;
let titleFitModel: GenerativeModel | null = null;
let issuesModel: GenerativeModel | null = null;
let judgeModel: GenerativeModel | null = null;

function onDeviceModel(ai: AI, responseConstraint: unknown): GenerativeModel {
  return getGenerativeModel(ai, {
    mode: InferenceMode.ONLY_ON_DEVICE,
    onDeviceParams: { createOptions: TEXT_IO, promptOptions: { responseConstraint } },
  } as Parameters<typeof getGenerativeModel>[1]);
}

export function createPrivateModels(ai: AI): void {
  candidateModel = onDeviceModel(
    ai,
    Schema.object({
      properties: {
        isBill: Schema.boolean(),
        jurisdiction: Schema.enumString({ enum: [...JURISDICTIONS] }),
        congressOrSession: Schema.integer(),
      },
      optionalProperties: ["congressOrSession"],
    }),
  );
  titleFitModel = onDeviceModel(ai, Schema.object({ properties: { fit: Schema.enumString({ enum: [...FITS] }) } }));
  issuesModel = onDeviceModel(
    ai,
    Schema.object({
      properties: {
        topics: Schema.array({ items: Schema.string() }),
        jurisdiction: Schema.enumString({ enum: [...JURISDICTIONS] }),
        lawmakers: Schema.array({
          items: Schema.object({
            properties: { name: Schema.string(), chamber: Schema.enumString({ enum: [...CHAMBERS, "unknown"] }), state: Schema.string() },
            optionalProperties: ["state"],
          }),
        }),
      },
    }),
  );
  judgeModel = onDeviceModel(ai, Schema.object({ properties: { answer: Schema.enumString({ enum: [...JUDGMENTS] }) } }));
}

function parseJson(text: string): Record<string, unknown> | null {
  try {
    const value: unknown = JSON.parse(text);
    return value && typeof value === "object" ? (value as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

// The headline often names the state when the sentences do not (B1: "AB 722" alone read as "other state").
export async function checkCandidate(input: { raw: string; snippet: string; dateline?: string; headline?: string }): Promise<CandidateCheck> {
  const { config } = getState();
  const headline = input.headline ? `HEADLINE: ${input.headline.slice(0, 200)}\n` : "";
  const prompt = `${config.promptCheckCandidate}\n\n${headline}SENTENCES:\n${input.snippet}\n\nDATELINE: ${input.dateline ?? "none"}\nREFERENCE: ${input.raw}`;
  const text = await runOnDevice(candidateModel!, prompt, `Check ${input.raw} in context`, "private");
  const parsed = parseJson(text);
  const jurisdiction = parsed?.jurisdiction;
  if (!parsed || typeof parsed.isBill !== "boolean" || !JURISDICTIONS.includes(jurisdiction as CandidateJurisdiction)) {
    return { isBill: false, jurisdiction: "unclear", congressOrSession: null };
  }
  const n = parsed.congressOrSession;
  return {
    isBill: parsed.isBill,
    jurisdiction: jurisdiction as CandidateJurisdiction,
    congressOrSession: typeof n === "number" && Number.isInteger(n) && n > 0 ? n : null,
  };
}

// The summary matters: titles like "DEFIANCE Act of 2025" say nothing about the subject (2026-11-28 test:
// title only -> unsure 3/3; with the summary's start -> fits 3/3, wrong bill -> does not fit 3/3).
const SUMMARY_CHARS = 600;

export async function checkTitleFit(input: { snippet: string; officialTitle: string; officialSummary?: string | null }): Promise<TitleFit> {
  const { config } = getState();
  const summary = input.officialSummary?.slice(0, SUMMARY_CHARS);
  const prompt = `${config.promptTitleFit}\n\nSENTENCES:\n${input.snippet}\n\nOFFICIAL TITLE: ${input.officialTitle}${summary ? `\nOFFICIAL SUMMARY (start): ${summary}` : ""}`;
  const text = await runOnDevice(titleFitModel!, prompt, "Check the official title fits", "private");
  const fit = parseJson(text)?.fit;
  return FITS.includes(fit as TitleFit) ? (fit as TitleFit) : "unsure";
}

// ---- Stories with no bill number (Phase 2.1). Code finds real bills; the model only reads the story and ranks.

export interface Lawmaker {
  name: string;
  chamber: (typeof CHAMBERS)[number] | null;
  state: string | null;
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
    .map((l) => l as { name?: unknown; chamber?: unknown; state?: unknown })
    .filter((l) => typeof l.name === "string" && l.name.trim().length > 0)
    .slice(0, 3)
    .map((l) => ({
      name: String(l.name).trim(),
      chamber: CHAMBERS.includes(l.chamber as Lawmaker["chamber"] & string) ? (l.chamber as Lawmaker["chamber"]) : null,
      state: typeof l.state === "string" && /^[A-Za-z]{2}$/.test(l.state) ? l.state.toUpperCase() : null,
    }));
}

export async function findIssues(input: { headline: string; text: string }): Promise<Issues> {
  const { config } = getState();
  const prompt = `${config.promptFindIssues}\n\nHEADLINE: ${input.headline.slice(0, 200)}\nSTORY:\n${input.text.slice(0, STORY_CHARS)}`;
  const parsed = parseJson(await runOnDevice(issuesModel!, prompt, "Find the story's topics", "private"));
  const jurisdiction = JURISDICTIONS.includes(parsed?.jurisdiction as CandidateJurisdiction) ? (parsed!.jurisdiction as CandidateJurisdiction) : "unclear";
  return { topics: cleanTopics(parsed?.topics), jurisdiction, lawmakers: cleanLawmakers(parsed?.lawmakers) };
}

// Decision-style: one strict question per bill, fixed answers, no free text. Code writes the reasons (rule 4).
// Tested in Chrome 2026-11-28, 3 runs each (E1): credit-union bill -> broad area 3/3; crypto ATM and naming bills -> different 3/3.
export type RelatedJudgment = (typeof JUDGMENTS)[number];

export async function judgeRelated(input: { headline: string; text: string; title: string }): Promise<RelatedJudgment> {
  const { config } = getState();
  const prompt = `${config.promptJudgeRelated}\n\nHEADLINE: ${input.headline.slice(0, 200)}\nSTORY: ${input.text.slice(0, RANK_STORY_CHARS)}\n\nBILL TITLE: ${input.title}`;
  const answer = parseJson(await runOnDevice(judgeModel!, prompt, "Judge a related bill", "private"))?.answer;
  // Anything unexpected counts as "different": a miss, never a wrong card.
  return JUDGMENTS.includes(answer as RelatedJudgment) ? (answer as RelatedJudgment) : "different";
}
