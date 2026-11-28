import { describe, expect, it } from "vitest";
import { ordinal, stageLabel, whereLabel } from "../src/labels";
import type { BillRecord } from "../src/record";

const rec = (over: Partial<BillRecord>): BillRecord => ({
  billId: "us-119-hr-1", jurisdiction: "us", congressOrSession: 119, displayNumber: "H.R. 1", title: "t", sponsor: null,
  cosponsorCount: null, originChamber: "House", actions: [], latestAction: null, lawNumber: null, summaryText: null,
  officialUrl: "https://www.congress.gov/", sessionEnded: false, source: "congress.gov", fetchedAt: 0, ...over,
});

describe("ordinal", () => {
  it.each([[119, "119th"], [121, "121st"], [122, "122nd"], [123, "123rd"], [111, "111th"], [112, "112th"], [113, "113th"]])("%i -> %s", (n, s) => {
    expect(ordinal(n)).toBe(s);
  });
});

describe("whereLabel", () => {
  it("federal House", () => expect(whereLabel(rec({}))).toBe("U.S. House · 119th Congress"));
  it("federal Senate", () => expect(whereLabel(rec({ originChamber: "Senate", congressOrSession: 118 }))).toBe("U.S. Senate · 118th Congress"));
  it("Wisconsin Assembly", () => expect(whereLabel(rec({ jurisdiction: "wi", congressOrSession: 2025, originChamber: "Assembly" }))).toBe("Wisconsin Assembly · 2025–2026 session"));
});

describe("stageLabel", () => {
  it.each([
    [rec({}), { reached: 0, outcome: null }, "Introduced"],
    [rec({}), { reached: 1, outcome: null }, "Reported by committee"],
    [rec({ jurisdiction: "wi", originChamber: "Assembly" }), { reached: 1, outcome: null }, "In committee"],
    [rec({}), { reached: 2, outcome: null }, "Passed the House"],
    [rec({ jurisdiction: "wi", originChamber: "Assembly" }), { reached: 2, outcome: null }, "Passed the Assembly"],
    [rec({ originChamber: null }), { reached: 2, outcome: null }, "Passed one chamber"],
    [rec({}), { reached: 3, outcome: null }, "Passed both chambers"],
    [rec({}), { reached: 4, outcome: "law" }, "Became law"],
    [rec({}), { reached: 3, outcome: "vetoed" }, "Vetoed"],
    [rec({}), { reached: 0, outcome: "failed" }, "Did not pass"],
  ] as const)("%#", (r, s, label) => {
    expect(stageLabel(r, s)).toBe(label);
  });
});
