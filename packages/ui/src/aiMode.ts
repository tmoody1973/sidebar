// The reader's AI mode. "device-only" turns off every cloud feature (rules 2 and 3). Stored on this device only.
export type AiMode = "device-first" | "device-only";

export interface AiModeStore {
  get(): Promise<AiMode>;
  set(m: AiMode): Promise<void>;
}

const KEY = "aiMode";
// Fail closed: nothing stored is the default; any other unknown value reads as device-only.
const valid = (v: unknown): AiMode => (v == null || v === "device-first" ? "device-first" : "device-only");

export function localStorageAiMode(): AiModeStore {
  return {
    get: async () => valid(globalThis.localStorage.getItem(KEY)),
    set: async (m) => globalThis.localStorage.setItem(KEY, m),
  };
}

export function chromeStorageAiMode(): AiModeStore {
  return {
    get: async () => valid((await chrome.storage.local.get(KEY))[KEY]),
    set: async (m) => chrome.storage.local.set({ [KEY]: m }),
  };
}
