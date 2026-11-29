// The guard runs before EVERY on-device call. The SDK sends a request to the cloud when
// LanguageModel is missing, even in ONLY_ON_DEVICE mode (@firebase/ai 3.1.0, callCloudOrDevice),
// so the privacy rule cannot rest on the mode setting alone.

export type ModelStatus = "no-interface" | "unavailable" | "downloadable" | "downloading" | "available";

export const TEXT_IO = {
  expectedInputs: [{ type: "text", languages: ["en"] }],
  expectedOutputs: [{ type: "text", languages: ["en"] }],
};

interface LanguageModelGlobal {
  availability(options: typeof TEXT_IO): Promise<Exclude<ModelStatus, "no-interface">>;
}

export class OnDeviceUnavailableError extends Error {
  constructor(readonly status: Exclude<ModelStatus, "available">) {
    super(`On-device model not ready: ${status}. Nothing was sent.`);
    this.name = "OnDeviceUnavailableError";
  }
}

export async function getModelStatus(): Promise<ModelStatus> {
  const languageModel = (globalThis as { LanguageModel?: LanguageModelGlobal }).LanguageModel;
  if (!languageModel) return "no-interface";
  return languageModel.availability(TEXT_IO);
}

export async function assertOnDeviceReady(): Promise<void> {
  const status = await getModelStatus();
  if (status !== "available") throw new OnDeviceUnavailableError(status);
}

// Loading the model into memory costs ~10 s on the first call after the panel opens (measured in
// Chrome 158). Opening one empty session when the panel opens pays that early. No prompt is sent.
let warmSession: Promise<unknown> | null = null;

export async function warmUp(): Promise<boolean> {
  if ((await getModelStatus()) !== "available") return false;
  const languageModel = (globalThis as { LanguageModel?: { create(options: typeof TEXT_IO): Promise<unknown> } }).LanguageModel;
  warmSession ??= languageModel!.create(TEXT_IO).catch((error: unknown) => {
    warmSession = null;
    throw error;
  });
  await warmSession;
  return true;
}
