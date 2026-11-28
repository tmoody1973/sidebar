// PUBLIC DOOR. Public bill text only (official summaries). On-device in the must-have.

import { getGenerativeModel, InferenceMode, type AI, type GenerativeModel } from "firebase/ai";
import { TEXT_IO } from "./guard";
import { runOnDevice } from "./run";
import { getState } from "./state";

export class TooLongError extends Error {
  constructor(readonly length: number, readonly cutoff: number) {
    super(`Official summary is ${length} characters; the on-device limit is ${cutoff}.`);
    this.name = "TooLongError";
  }
}

let summaryModel: GenerativeModel | null = null;

export function createPublicModels(ai: AI): GenerativeModel {
  summaryModel = getGenerativeModel(ai, {
    mode: InferenceMode.ONLY_ON_DEVICE,
    onDeviceParams: { createOptions: TEXT_IO },
  } as Parameters<typeof getGenerativeModel>[1]);
  return summaryModel;
}

export async function summarizeOfficial(input: { text: string; length: "card" | "page" }): Promise<{ text: string; where: "on-device" }> {
  const { config } = getState();
  if (input.text.length > config.summaryCharCutoff) throw new TooLongError(input.text.length, config.summaryCharCutoff);
  const instruction = input.length === "card" ? config.promptSummaryCard : config.promptSummaryPage;
  const text = await runOnDevice(summaryModel!, `${instruction}\n\nOFFICIAL SUMMARY:\n${input.text}`, "Plain-language summary", "public");
  return { text: text.trim(), where: "on-device" };
}
