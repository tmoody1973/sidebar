// The reader's device settings: one typed store with two adapters (website localStorage, extension chrome.storage.local).
// Nothing here goes to Firestore (plan 2A, D1a and D4a). Each copy of Sidebar keeps its own.
import type { AiMode } from "../aiMode";
import type { CloudConsent } from "../consent";

export type LedgerDays = 7 | 30 | "forever";
export interface Location {
  state: "WI";
  congressional: number | null;
  stateSenate: number | null;
  assembly: number | null;
}

export interface DeviceSettings {
  aiMode: AiMode;
  cloudConsent: CloudConsent;
  readingTrail: "device" | "sync";
  ledgerDays: LedgerDays;
  view: "citizen" | "journalist" | "student";
  readingLevel: "plain" | "standard" | "detailed";
  location: Location | null;
  whenToRun: "click" | "approved-sites";
  alerts: "off" | "weekly" | "moves";
  personalContext: string;
}

export const PERSONAL_CONTEXT_MAX = 500;
const DISTRICT_MAX = { congressional: 8, stateSenate: 33, assembly: 99 } as const;

export const SETTING_DEFAULTS: DeviceSettings = {
  aiMode: "device-first",
  cloudConsent: "ask",
  readingTrail: "device",
  ledgerDays: 30,
  view: "citizen",
  readingLevel: "standard",
  location: null,
  whenToRun: "click",
  alerts: "off",
  personalContext: "",
};

export const SETTING_KEYS = Object.keys(SETTING_DEFAULTS) as (keyof DeviceSettings)[];
// These two keep their raw-string form so a saved choice from before this store still reads.
const RAW_KEYS: readonly (keyof DeviceSettings)[] = ["aiMode", "cloudConsent"];

const oneOf = <T extends string>(raw: unknown, allowed: readonly T[], fallback: T): T => (allowed.includes(raw as T) ? (raw as T) : fallback);
const missing = (raw: unknown) => raw === null || raw === undefined;

function district(raw: unknown, max: number): number | null {
  return typeof raw === "number" && Number.isInteger(raw) && raw >= 1 && raw <= max ? raw : null;
}

// Stored values are not trusted. Nothing stored reads as the default; anything unreadable reads as the safe choice
// (device-only, ask, keep forever, nothing automatic), so an odd value can never open a cloud door or delete the ledger.
export function parseSetting<K extends keyof DeviceSettings>(key: K, raw: unknown): DeviceSettings[K] {
  const out = ((): DeviceSettings[keyof DeviceSettings] => {
    switch (key) {
      case "aiMode": return missing(raw) ? "device-first" : raw === "device-first" ? "device-first" : "device-only";
      case "cloudConsent": return oneOf(raw, ["always", "never", "ask"], "ask");
      case "readingTrail": return oneOf(raw, ["device", "sync"], "device");
      case "ledgerDays": return missing(raw) ? 30 : raw === 7 || raw === 30 ? raw : "forever";
      case "view": return oneOf(raw, ["citizen", "journalist", "student"], "citizen");
      case "readingLevel": return oneOf(raw, ["plain", "standard", "detailed"], "standard");
      case "whenToRun": return oneOf(raw, ["click", "approved-sites"], "click");
      case "alerts": return oneOf(raw, ["off", "weekly", "moves"], "off");
      case "personalContext": return typeof raw === "string" ? raw.slice(0, PERSONAL_CONTEXT_MAX) : "";
      case "location": {
        if (typeof raw !== "object" || raw === null) return null;
        const l = raw as Record<string, unknown>;
        return {
          state: "WI",
          congressional: district(l.congressional, DISTRICT_MAX.congressional),
          stateSenate: district(l.stateSenate, DISTRICT_MAX.stateSenate),
          assembly: district(l.assembly, DISTRICT_MAX.assembly),
        };
      }
    }
  })();
  return out as DeviceSettings[K];
}

export interface SettingsStore {
  get<K extends keyof DeviceSettings>(key: K): Promise<DeviceSettings[K]>;
  set<K extends keyof DeviceSettings>(key: K, value: DeviceSettings[K]): Promise<void>;
  subscribe(key: keyof DeviceSettings, cb: () => void): () => void;
  clear(): Promise<void>;
}

// Same-page writes tell every subscriber on the page (the storage event only reaches other tabs).
const pageListeners = new Set<(key: string | null) => void>();
const notifyPage = (key: string | null) => pageListeners.forEach((l) => l(key));

function decode(key: keyof DeviceSettings, text: string | null): unknown {
  if (text === null) return undefined;
  if (RAW_KEYS.includes(key)) return text;
  try {
    return JSON.parse(text) as unknown;
  } catch {
    return text; // not valid JSON: parseSetting reads it as the safe choice
  }
}

export function localStorageSettings(): SettingsStore {
  return {
    get: async (key) => parseSetting(key, decode(key, globalThis.localStorage.getItem(key))),
    set: async (key, value) => {
      globalThis.localStorage.setItem(key, RAW_KEYS.includes(key) ? String(value) : JSON.stringify(value));
      notifyPage(key);
    },
    subscribe(key, cb) {
      const onStorage = (e: StorageEvent) => {
        if (e.key === null || e.key === key) cb();
      };
      const onPage = (k: string | null) => {
        if (k === null || k === key) cb();
      };
      window.addEventListener("storage", onStorage);
      pageListeners.add(onPage);
      return () => {
        window.removeEventListener("storage", onStorage);
        pageListeners.delete(onPage);
      };
    },
    clear: async () => {
      for (const key of SETTING_KEYS) globalThis.localStorage.removeItem(key);
      notifyPage(null);
    },
  };
}

export function chromeStorageSettings(): SettingsStore {
  return {
    get: async (key) => parseSetting(key, (await chrome.storage.local.get(key))[key]),
    set: async (key, value) => chrome.storage.local.set({ [key]: value }),
    subscribe(key, cb) {
      const onChanged = chrome.storage.onChanged;
      const listener = (changes: Record<string, unknown>, area: string) => {
        if (area === "local" && key in changes) cb();
      };
      onChanged?.addListener(listener);
      return () => onChanged?.removeListener(listener);
    },
    clear: async () => chrome.storage.local.remove([...SETTING_KEYS]),
  };
}

// In memory only: for tests and for pages that must run without a browser store.
export function memorySettings(initial: Partial<DeviceSettings> = {}): SettingsStore {
  const data: Partial<DeviceSettings> = { ...initial };
  const listeners = new Set<{ key: string | null; cb: () => void }>();
  const tell = (key: string | null) => listeners.forEach((l) => (key === null || l.key === key) && l.cb());
  return {
    get: async (key) => parseSetting(key, data[key]),
    set: async (key, value) => {
      (data as Record<string, unknown>)[key] = value;
      tell(key);
    },
    subscribe(key, cb) {
      const l = { key, cb };
      listeners.add(l);
      return () => void listeners.delete(l);
    },
    clear: async () => {
      for (const key of SETTING_KEYS) delete data[key];
      tell(null);
    },
  };
}
