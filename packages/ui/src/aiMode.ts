import { chromeStorageSettings, localStorageSettings, type SettingsStore } from "./settings/store";

// The reader's AI mode. "device-only" turns off every cloud feature (rules 2 and 3). Stored on this device only.
export type AiMode = "device-first" | "device-only";

export interface AiModeStore {
  get(): Promise<AiMode>;
  set(m: AiMode): Promise<void>;
}

// Fail closed (parseSetting): nothing stored is the default; any other unknown value reads as device-only.
const over = (s: SettingsStore): AiModeStore => ({ get: () => s.get("aiMode"), set: (m) => s.set("aiMode", m) });

export const localStorageAiMode = (): AiModeStore => over(localStorageSettings());
export const chromeStorageAiMode = (): AiModeStore => over(chromeStorageSettings());
