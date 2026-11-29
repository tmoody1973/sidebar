import { fromInferenceSource, timed, type Door } from "@sidebar/core";
import type { GenerativeModel } from "firebase/ai";
import { assertOnDeviceReady } from "./guard";
import { getState } from "./state";

// Runs one on-device prompt: guard first, then the SDK, then one ledger row from the SDK's own report.
export async function runOnDevice(model: GenerativeModel, prompt: string, task: string, door: Door): Promise<string> {
  await timed(`guard: ${task}`, assertOnDeviceReady);
  const result = await timed(`model: ${task}`, () => model.generateContent(prompt));
  const where = fromInferenceSource(result.response.inferenceSource);
  const { ledger } = getState();
  await ledger.append({ task, where, door, sent: where === "on-device" ? "Nothing" : "Prompt ran in the cloud (unexpected)" });
  if (where !== "on-device") throw new Error("An on-device call ran in the cloud. Stopped.");
  return result.response.text();
}

// Hybrid run for PUBLIC text only, after the reader's consent: the SDK picks device or cloud, and the
// ledger row says what actually happened (rule 5). `sentIfCloud` names exactly what left the device.
export async function runHybrid(model: GenerativeModel, prompt: string, task: string, sentIfCloud: string): Promise<{ text: string; where: "on-device" | "cloud" }> {
  let result: Awaited<ReturnType<GenerativeModel["generateContent"]>>;
  try {
    result = await model.generateContent(prompt);
  } catch (error) {
    // The request may already have left the device (a cloud error such as quota). Rule 5: log it anyway,
    // as cloud — over-reporting the cloud is safe; claiming on-device for cloud work is not.
    await getState().ledger.append({ task, where: "cloud", door: "public", sent: `${sentIfCloud}. The cloud model returned an error; no summary came back.` });
    throw error;
  }
  const where = fromInferenceSource(result.response.inferenceSource);
  const { ledger } = getState();
  await ledger.append({ task, where, door: "public", sent: where === "cloud" ? sentIfCloud : "Nothing" });
  return { text: result.response.text(), where: where === "cloud" ? "cloud" : "on-device" };
}

