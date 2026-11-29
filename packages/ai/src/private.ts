// PRIVATE DOOR. Article text and personal data enter Sidebar's AI only here.
// Every model in this file is ONLY_ON_DEVICE, and every call goes through the guard.
// The prompts, parsing and voting live in reader.ts, which reaches no model; this door hands it the only ask it has.

import { getGenerativeModel, InferenceMode, type AI, type GenerativeModel } from "firebase/ai";
import { TEXT_IO } from "./guard";
import { makeReader, type Ask } from "./reader";
import { runOnDevice } from "./run";
import { plainSchema } from "./schema";

export type { CandidateCheck, CandidateJurisdiction, Issues, Lawmaker, RelatedJudgment, TitleFit } from "./reader";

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
}

// One model per ask: the SDK keeps one Chrome session per model and destroys it when that model starts the next
// (see public.ts), and every ask carries its own answer format.
const onDeviceAsk: Ask = ({ prompt, schema, task }) => {
  if (!aiRef) throw new Error("AI module used before initAi()");
  return runOnDevice(onDeviceModel(aiRef, schema), prompt, task, "private");
};

const reader = makeReader(onDeviceAsk, { fitsPerAsk: "one" });

export const { checkCandidates, checkTitleFits, findIssues, judgeRelatedMany } = reader;
