// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { chromeStorageSettings, localStorageSettings, parseSetting, SETTING_DEFAULTS } from "../src/settings/store";

describe("parseSetting fails closed", () => {
  it("reads odd stored values as the safe choice", () => {
    expect(parseSetting("aiMode", "device-first ")).toBe("device-only");
    expect(parseSetting("aiMode", null)).toBe("device-first");
    expect(parseSetting("cloudConsent", 42)).toBe("ask");
    expect(parseSetting("ledgerDays", "x")).toBe("forever");
    expect(parseSetting("ledgerDays", 7)).toBe(7);
    expect(parseSetting("ledgerDays", undefined)).toBe(30);
    expect(parseSetting("whenToRun", "approved-sites ")).toBe("click");
    expect(parseSetting("alerts", 3)).toBe("off");
    expect(parseSetting("readingTrail", "sync-please")).toBe("device");
  });
  it("keeps districts only when they are whole numbers in range", () => {
    const l = parseSetting("location", { state: "WI", congressional: 9, stateSenate: 33, assembly: 100 });
    expect(l).toEqual({ state: "WI", congressional: null, stateSenate: 33, assembly: null });
    expect(parseSetting("location", { state: "WI", congressional: 2.5, stateSenate: null, assembly: 1 })?.congressional).toBeNull();
    expect(parseSetting("location", "nonsense")).toBeNull();
  });
  it("cuts personal context to 500 characters and rejects non-strings", () => {
    expect(parseSetting("personalContext", "x".repeat(600))).toHaveLength(500);
    expect(parseSetting("personalContext", 5)).toBe("");
  });
  it("has the PRD defaults", () => {
    expect(SETTING_DEFAULTS).toEqual({
      aiMode: "device-first", cloudConsent: "ask", readingTrail: "device", ledgerDays: 30, view: "citizen", readingLevel: "standard",
      location: null, whenToRun: "click", alerts: "off", personalContext: "",
    });
  });
});

describe("localStorageSettings", () => {
  beforeEach(() => localStorage.clear());
  afterEach(() => vi.restoreAllMocks());

  it("reads a legacy raw aiMode and keeps writing it raw", async () => {
    localStorage.setItem("aiMode", "device-only");
    const s = localStorageSettings();
    expect(await s.get("aiMode")).toBe("device-only");
    await s.set("aiMode", "device-first");
    expect(localStorage.getItem("aiMode")).toBe("device-first");
    await s.set("cloudConsent", "never");
    expect(localStorage.getItem("cloudConsent")).toBe("never");
  });
  it("stores other settings as JSON and reads defaults when empty", async () => {
    const s = localStorageSettings();
    expect(await s.get("ledgerDays")).toBe(30);
    await s.set("ledgerDays", "forever");
    expect(localStorage.getItem("ledgerDays")).toBe('"forever"');
    expect(await s.get("ledgerDays")).toBe("forever");
  });
  it("rejects when the storage cannot be read, never inventing a value", async () => {
    vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
      throw new Error("blocked");
    });
    await expect(localStorageSettings().get("aiMode")).rejects.toThrow();
  });
  it("fires subscribers on a storage event for its key only, and on a same-page write", async () => {
    const s = localStorageSettings();
    const cb = vi.fn();
    const off = s.subscribe("aiMode", cb);
    window.dispatchEvent(new StorageEvent("storage", { key: "cloudConsent" }));
    expect(cb).not.toHaveBeenCalled();
    window.dispatchEvent(new StorageEvent("storage", { key: "aiMode" }));
    expect(cb).toHaveBeenCalledTimes(1);
    await s.set("aiMode", "device-only");
    expect(cb).toHaveBeenCalledTimes(2);
    off();
    window.dispatchEvent(new StorageEvent("storage", { key: "aiMode" }));
    expect(cb).toHaveBeenCalledTimes(2);
  });
  it("clear removes every setting", async () => {
    const s = localStorageSettings();
    await s.set("view", "student");
    await s.set("aiMode", "device-only");
    localStorage.setItem("ledger", "[]");
    await s.clear();
    expect(await s.get("view")).toBe("citizen");
    expect(localStorage.getItem("aiMode")).toBeNull();
    expect(localStorage.getItem("ledger")).toBe("[]");
  });
});

describe("chromeStorageSettings", () => {
  type Listener = (changes: Record<string, unknown>, area: string) => void;
  let data: Record<string, unknown>;
  let listeners: Listener[];
  beforeEach(() => {
    data = {};
    listeners = [];
    (globalThis as Record<string, unknown>).chrome = {
      storage: {
        local: {
          get: async (k: string) => (k in data ? { [k]: data[k] } : {}),
          set: async (o: Record<string, unknown>) => void Object.assign(data, o),
          remove: async (ks: string[]) => void ks.forEach((k) => delete data[k]),
        },
        onChanged: { addListener: (l: Listener) => listeners.push(l), removeListener: (l: Listener) => void (listeners = listeners.filter((x) => x !== l)) },
      },
    };
  });
  it("reads, writes and defaults", async () => {
    const s = chromeStorageSettings();
    expect(await s.get("aiMode")).toBe("device-first");
    await s.set("aiMode", "device-only");
    expect(data.aiMode).toBe("device-only");
    await s.set("location", { state: "WI", congressional: 4, stateSenate: null, assembly: null });
    expect((await s.get("location"))?.congressional).toBe(4);
  });
  it("fires on onChanged for area local and its key only", () => {
    const cb = vi.fn();
    chromeStorageSettings().subscribe("aiMode", cb);
    for (const l of listeners) l({ aiMode: {} }, "sync");
    for (const l of listeners) l({ view: {} }, "local");
    expect(cb).not.toHaveBeenCalled();
    for (const l of listeners) l({ aiMode: {} }, "local");
    expect(cb).toHaveBeenCalledTimes(1);
  });
});
