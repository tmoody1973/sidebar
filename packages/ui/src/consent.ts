import type { AiMode } from "./aiMode";

// The reader's choice about sending PUBLIC official summaries to the cloud (rule 3). Stored on this device only.
export type CloudConsent = "ask" | "always" | "never";
export type CloudReason = "too-long" | "no-model" | null;

export interface ConsentStore {
  get(): Promise<CloudConsent>;
  set(c: CloudConsent): Promise<void>;
}

const KEY = "cloudConsent";
const valid = (v: unknown): CloudConsent => (v === "always" || v === "never" ? v : "ask");

export function localStorageConsent(): ConsentStore {
  return {
    get: async () => valid(globalThis.localStorage.getItem(KEY)),
    set: async (c) => globalThis.localStorage.setItem(KEY, c),
  };
}

export function chromeStorageConsent(): ConsentStore {
  return {
    get: async () => valid((await chrome.storage.local.get(KEY))[KEY]),
    set: async (c) => chrome.storage.local.set({ [KEY]: c }),
  };
}

// device: the on-device path can do it. cloud: allowed without asking. ask: show the consent card. none: stay on the device.
// device-only (the AI mode) beats consent: no cloud call and no consent card.
export function decideSummary(input: { reason: CloudReason; consent: CloudConsent; mode: AiMode }): "device" | "cloud" | "ask" | "none" {
  if (input.reason === null) return "device";
  if (input.mode === "device-only") return "none";
  return input.consent === "always" ? "cloud" : input.consent === "never" ? "none" : "ask";
}
