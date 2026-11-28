import { fromInferenceSource, type Door } from "@sidebar/core";
import type { GenerativeModel } from "firebase/ai";
import { assertOnDeviceReady } from "./guard";
import { getState } from "./state";

// Runs one on-device prompt: guard first, then the SDK, then one ledger row from the SDK's own report.
export async function runOnDevice(model: GenerativeModel, prompt: string, task: string, door: Door): Promise<string> {
  await assertOnDeviceReady();
  const result = await model.generateContent(prompt);
  const where = fromInferenceSource(result.response.inferenceSource);
  const { ledger } = getState();
  await ledger.append({ task, where, door, sent: where === "on-device" ? "Nothing" : "Prompt ran in the cloud (unexpected)" });
  if (where !== "on-device") throw new Error("An on-device call ran in the cloud. Stopped.");
  return result.response.text();
}
