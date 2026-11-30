import { describe, expect, it, vi } from "vitest";
import { createLedger, memoryStore } from "@sidebar/core";
import { exportData } from "../src/settings/exportData";
import { memorySettings } from "../src/settings/store";

describe("exportData", () => {
  it("builds one JSON file: exportedAt, settings, docket, privacyLedger, 2-space indent", async () => {
    const ledger = createLedger(memoryStore());
    await ledger.append({ task: "Fetch official record", where: "lookup", door: "public", sent: "Bill number: H.R. 1" });
    const settings = memorySettings({ aiMode: "device-only", ledgerDays: 7, personalContext: "I rent." });
    const entries = [{ billId: "us-119-hr-1", lastSeenActionDate: "2026-01-02", lastSeenActionText: "Introduced" }];
    const text = await exportData({ settings, ledger, loadEntries: async () => entries, now: new Date(2026, 10, 30, 12) });
    expect(text.startsWith('{\n  "exportedAt"')).toBe(true);
    const out = JSON.parse(text) as Record<string, unknown>;
    expect(Object.keys(out)).toEqual(["exportedAt", "settings", "docket", "privacyLedger"]);
    expect(out.exportedAt).toBe(new Date(2026, 10, 30, 12).toISOString());
    expect(out.docket).toEqual(entries);
    expect((out.privacyLedger as { task: string }[])[0]!.task).toBe("Fetch official record");
    expect(out.settings).toMatchObject({ aiMode: "device-only", ledgerDays: 7, view: "citizen", cloudConsent: "ask" });
  });

  it("includes personal context: the file stays on this computer", async () => {
    const text = await exportData({ settings: memorySettings({ personalContext: "I rent." }), ledger: createLedger(memoryStore()), loadEntries: async () => [], now: new Date() });
    expect((JSON.parse(text) as { settings: { personalContext: string } }).settings.personalContext).toBe("I rent.");
  });

  it("fails as a whole if the docket cannot be read, rather than writing a file that looks complete", async () => {
    const loadEntries = vi.fn(async () => Promise.reject(new Error("offline")));
    await expect(exportData({ settings: memorySettings(), ledger: createLedger(memoryStore()), loadEntries, now: new Date() })).rejects.toThrow("offline");
  });

  it("includes the topic watches and their listed bills when they are provided, after the docket", async () => {
    const watches = [{
      id: "w1", keywords: ["rent increases"], where: "both" as const, from: "article" as const, paused: false,
      createdAt: new Date(Date.UTC(2026, 10, 24, 15)), lastRunAt: new Date(Date.UTC(2026, 10, 30, 8)), skipped: ["wi" as const],
      matches: [{ billId: "us-119-hr-1", title: "A bill", foundAt: new Date(Date.UTC(2026, 10, 25, 8)) }],
    }];
    const text = await exportData({ settings: memorySettings(), ledger: createLedger(memoryStore()), loadEntries: async () => [], loadWatches: async () => watches, now: new Date(2026, 10, 30, 12) });
    const out = JSON.parse(text) as Record<string, unknown>;
    expect(Object.keys(out)).toEqual(["exportedAt", "settings", "docket", "topicWatches", "privacyLedger"]);
    expect(out.topicWatches).toEqual([{
      keywords: ["rent increases"], where: "both", from: "article", paused: false, createdAt: "2026-11-24T15:00:00.000Z", lastRunAt: "2026-11-30T08:00:00.000Z", skipped: ["wi"],
      matches: [{ billId: "us-119-hr-1", title: "A bill", foundAt: "2026-11-25T08:00:00.000Z" }],
    }]);
  });

  it("fails as a whole if the watches cannot be read", async () => {
    const loadWatches = vi.fn(async () => Promise.reject(new Error("offline")));
    await expect(exportData({ settings: memorySettings(), ledger: createLedger(memoryStore()), loadEntries: async () => [], loadWatches, now: new Date() })).rejects.toThrow("offline");
  });
});
