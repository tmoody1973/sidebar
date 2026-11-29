import { describe, expect, it } from "vitest";
import { ordinal, stageLabel, whereLabel, agreementLabel } from "../src/labels";
import type { BillRecord } from "../src/record";

const rec = (over: Partial<BillRecord>): BillRecord => ({
  billId: "us-119-hr-1", jurisdiction: "us", congressOrSession: 119, displayNumber: "H.R. 1", title: "t", shortTitle: null, otherTitles: [], sponsor: null,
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

describe("longDate", () => {
  it("formats an ISO day", async () => {
    const { longDate } = await import("../src/labels");
    expect(longDate("2025-07-04")).toBe("Jul 4, 2025");
  });
  it.each([null, "", "not a date"])("says Not listed for %j", async (v) => {
    const { longDate } = await import("../src/labels");
    expect(longDate(v)).toBe("Not listed");
  });
});

describe("safeUrl", () => {
  it("keeps https links", async () => {
    const { safeUrl } = await import("../src/labels");
    expect(safeUrl("https://www.congress.gov/bill/119th-congress/house-bill/1", "https://www.congress.gov/")).toBe("https://www.congress.gov/bill/119th-congress/house-bill/1");
  });
  it.each(["javascript:alert(1)", "http://example.com", "data:text/html,x", "", "not a url"])("replaces %j with the fallback", async (u) => {
    const { safeUrl } = await import("../src/labels");
    expect(safeUrl(u, "https://www.congress.gov/")).toBe("https://www.congress.gov/");
  });
});

describe("agreementLabel", () => {
  it("says how many rotated on-device checks agreed, with no percentages or confidence claims", () => {
    const two = agreementLabel({ agree: 2, asked: 2 });
    const three = agreementLabel({ agree: 2, asked: 3 });
    expect(two).toBe("Checked on your device: 2 of 2 checks agreed (answer order rotated).");
    expect(three).toBe("Checked on your device: 2 of 3 checks agreed (answer order rotated).");
    for (const s of [two, three]) {
      expect(s).not.toContain("%");
      expect(s.toLowerCase()).not.toContain("confiden");
    }
  });
});
