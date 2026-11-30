// PUBLIC DOOR. Public bill text only (official summaries). Device first; the cloud only after the reader consents.

import { getGenerativeModel, InferenceMode, type AI, type GenerativeModel } from "firebase/ai";
import type { SummaryLanguage } from "@sidebar/core";
import { OnDeviceUnavailableError, TEXT_IO, type ModelStatus } from "./guard";
import { runHybrid, runOnDevice } from "./run";
import { getState } from "./state";

export class TooLongError extends Error {
  constructor(readonly length: number, readonly cutoff: number) {
    super(`Official summary is ${length} characters; the on-device limit is ${cutoff}.`);
    this.name = "TooLongError";
  }
}

let aiRef: AI | null = null;

const CLOUD_MAX_CHARS = 200_000;

// One model object per summary: the SDK keeps one Chrome session per model and destroys it when that
// model starts the next, so a shared model let a second card's summary kill the first one mid-answer.
// The output language is fixed when Chrome creates the session (Prompt API expectedOutputs); input stays English.
function onDeviceSummaryModel(language: SummaryLanguage = "en"): GenerativeModel {
  const createOptions = language === "en" ? TEXT_IO : { ...TEXT_IO, expectedOutputs: [{ type: "text", languages: [language] }] };
  return getGenerativeModel(aiRef!, {
    mode: InferenceMode.ONLY_ON_DEVICE,
    onDeviceParams: { createOptions },
  } as Parameters<typeof getGenerativeModel>[1]);
}

const LANGUAGE_NAMES: Record<Exclude<SummaryLanguage, "en">, string> = { es: "Spanish", ja: "Japanese", fr: "French", de: "German" };
const CLOUD_STOP = "An on-device call ran in the cloud";

export function createPublicModels(ai: AI): GenerativeModel {
  aiRef = ai;
  return onDeviceSummaryModel();
}

export async function summarizeOfficial(input: { text: string; length: "card" | "page"; language?: SummaryLanguage }): Promise<{ text: string; where: "on-device" }> {
  const { config } = getState();
  if (input.text.length > config.summaryCharCutoff) throw new TooLongError(input.text.length, config.summaryCharCutoff);
  const instruction = input.length === "card" ? config.promptSummaryCard : config.promptSummaryPage;
  const run = async (language: SummaryLanguage) => {
    const ask = language === "en" ? instruction : `${instruction} ${config.promptSummaryLanguage.replace("{language}", LANGUAGE_NAMES[language])}`;
    return (await runOnDevice(onDeviceSummaryModel(language), `${ask}\n\nOFFICIAL SUMMARY:\n${input.text}`, "Plain-language summary", "public")).trim();
  };
  const language = input.language ?? "en";
  if (language === "en") return { text: await run("en"), where: "on-device" };
  try {
    return { text: await run(language), where: "on-device" };
  } catch (error) {
    // This Chrome may not write that language (NotSupportedError). Retry once in English; the cloud stop stays loud.
    if (error instanceof OnDeviceUnavailableError || String((error as Error)?.message).startsWith(CLOUD_STOP)) throw error;
    return { text: await run("en"), where: "on-device" };
  }
}

// When the on-device path cannot summarize, and why: decides whether the consent card is needed.
export function cloudReason(input: { textLength: number; modelStatus: ModelStatus }): "too-long" | "no-model" | null {
  if (input.modelStatus !== "available") return "no-model";
  if (input.textLength > getState().config.summaryCharCutoff) return "too-long";
  return null;
}

// Call only after consent. Under the cutoff: PREFER_ON_DEVICE (device when available, else cloud).
// Over it: ONLY_IN_CLOUD, because @firebase/ai 3.1.0 does not retry in the cloud when a device call fails.
// The AI mode is read first, at the moment of the call (the state the consented door reads): "On-device only" chosen
// while a consent card was open, or with "always" saved, gets the on-device path or that path's own error
// (TooLongError, OnDeviceUnavailableError), which callers show as "no AI text". No cloud model, no cloud row.
export async function summarizeOfficialHybrid(input: { text: string; length: "card" | "page"; label: string }): Promise<{ text: string; where: "on-device" | "cloud" }> {
  const { config, cloudAllowed } = getState();
  if (!cloudAllowed || !(await cloudAllowed())) return summarizeOfficial({ text: input.text, length: input.length });
  const tooLong = input.text.length > config.summaryCharCutoff;
  const text = input.text.slice(0, CLOUD_MAX_CHARS);
  const model = getGenerativeModel(aiRef!, {
    mode: tooLong ? InferenceMode.ONLY_IN_CLOUD : InferenceMode.PREFER_ON_DEVICE,
    inCloudParams: { model: config.cloudModelName },
    onDeviceParams: { createOptions: TEXT_IO },
  } as Parameters<typeof getGenerativeModel>[1]);
  const instruction = input.length === "card" ? config.promptSummaryCard : config.promptSummaryPage;
  const r = await runHybrid(model, `${instruction}\n\nOFFICIAL SUMMARY:\n${text}`, "Plain-language summary", `Public official summary of ${input.label} (${text.length} characters)`);
  return { text: r.text.trim(), where: r.where };
}

