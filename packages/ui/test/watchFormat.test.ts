import { describe, expect, it } from "vitest";
import type { BillRecord } from "@sidebar/core";
import { checkedLabel, createWatchSent, matchNote, matchTag, metaLine, type Watch } from "../src/watches/format";

const NOW = new Date(2026, 10, 30, 12, 0); // Nov 30, 2026, local time
const at = (m: number, d: number, h = 2, min = 0, y = 2026) => new Date(y, m, d, h, min);

describe("checkedLabel", () => {
  it.each([
    [at(10, 30), "today, 2:00 AM"],
    [at(10, 29, 14, 5), "yesterday, 2:05 PM"],
    [at(10, 28), "Nov 28, 2:00 AM"],
    [at(10, 28, 0, 30, 2025), "Nov 28, 2025, 12:30 AM"],
    [at(10, 30, 12, 0), "today, 12:00 PM"],
  ])("%s -> %s", (when, label) => {
    expect(checkedLabel(when, NOW)).toBe(label);
  });
});

const watch = (over: Partial<Watch> = {}): Watch => ({
  id: "w1", keywords: ["rent increases"], where: "both", from: "typed", paused: false, createdAt: at(10, 24, 9), lastRunAt: at(10, 30), skipped: [], matches: [], ...over,
});

describe("metaLine", () => {
  it("matches the design's two samples", () => {
    expect(metaLine(watch({ from: "article" }), NOW)).toBe("Congress and Wisconsin · last checked today, 2:00 AM · from an article you read Nov 24");
    expect(metaLine(watch({ where: "us" }), NOW)).toBe("Congress · last checked today, 2:00 AM");
  });
  it("says when a watch is paused", () => {
    expect(metaLine(watch({ where: "us", paused: true }), NOW)).toBe("Congress · last checked today, 2:00 AM · paused");
  });
  it("does not blame the index when a place's search failed as the watch was created", () => {
    const created = at(10, 30, 9);
    expect(metaLine(watch({ skipped: ["wi"], createdAt: created, lastRunAt: created }), NOW)).toBe(
      "Congress and Wisconsin · last checked today, 9:00 AM · Wisconsin was not searched when you created this watch. Sidebar tries again tonight.",
    );
  });
  it("says which place was not checked", () => {
    expect(metaLine(watch({ skipped: ["wi"] }), NOW)).toBe(
      "Congress and Wisconsin · last checked today, 2:00 AM · Wisconsin not checked: Sidebar's Wisconsin index is out of date.",
    );
  });
});

const record = (latest: string | null, over: Partial<BillRecord> = {}): BillRecord =>
  ({
    billId: "us-119-hr-1234", jurisdiction: "us", congressOrSession: 119, displayNumber: "H.R. 1234", title: "Insulin Price Cap Act", shortTitle: null, otherTitles: [],
    sponsor: null, cosponsorCount: null, originChamber: "House", actions: [], latestAction: latest ? { date: latest, text: "Reported by the Committee on Energy and Commerce" } : null,
    lawNumber: null, summaryText: null, officialUrl: "https://example.gov", sessionEnded: false, source: "congress.gov", fetchedAt: 0, ...over,
  }) as BillRecord;

describe("matchTag", () => {
  it("is Moved when the official record has an action after the day the bill was found", () => {
    expect(matchTag(at(10, 10), record("2026-11-19"))).toBe("moved");
  });
  it("is New on the day it was found, before it, or with no record or no action", () => {
    expect(matchTag(at(10, 19, 8), record("2026-11-19"))).toBe("new");
    expect(matchTag(at(10, 19), record("2026-11-01"))).toBe("new");
    expect(matchTag(at(10, 19), null)).toBe("new");
    expect(matchTag(at(10, 19), record(null))).toBe("new");
  });
});

describe("matchNote", () => {
  it("names the chamber, the stage and the latest action date", () => {
    const r = record("2026-11-19", { actions: [{ date: "2026-11-19", text: "Reported by the Committee on Energy and Commerce", code: "5000", classification: ["committee-passage"], chamber: "House" }] });
    expect(matchNote(r, NOW)).toMatch(/^U\.S\. House · .+ Nov 19$/);
  });
  it("drops the date when the record has none", () => {
    expect(matchNote(record(null), NOW)).toMatch(/^U\.S\. House · [^0-9]+$/);
  });
});

describe("createWatchSent", () => {
  it("lists the words, the place and where they are saved", () => {
    expect(createWatchSent(["school funding", "voucher"], "both", "typed")).toBe(
      'Keywords you chose: "school funding", "voucher". Where: Congress and Wisconsin. Saved to your Sidebar account and checked against official records every night.',
    );
  });
  it("says the cloud model chose them, mirroring the search row, when it did", () => {
    expect(createWatchSent(["insulin"], "us", "article", "cloud")).toBe(
      'Keywords chosen by the cloud model from the story: "insulin". Where: Congress. Saved to your Sidebar account and checked against official records every night.',
    );
  });
  it("says the words were chosen on the device for a story", () => {
    expect(createWatchSent(["insulin"], "us", "article")).toBe(
      'Keywords chosen on this device from the story: "insulin". Where: Congress. Saved to your Sidebar account and checked against official records every night.',
    );
  });
});
