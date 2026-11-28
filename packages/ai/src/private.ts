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

let candidateModel: GenerativeModel | null = null;
let titleFitModel: GenerativeModel | null = null;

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
