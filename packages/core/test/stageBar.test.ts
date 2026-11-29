import { describe, expect, it } from "vitest";
import type { BillRecord } from "../src/record";
import type { StageResult } from "../src/stage";
import { stageBar, stageNames } from "../src/stageBar";

const rec = (jurisdiction: "us" | "wi", origin: BillRecord["originChamber"]): BillRecord => ({
  billId: jurisdiction === "us" ? "us-119-hr-9" : "wi-2025-ab-50",
  jurisdiction,
  congressOrSession: jurisdiction === "us" ? 119 : 2025,
  displayNumber: "X 9",
  title: "Example Act",
  shortTitle: null,
  otherTitles: [],
  sponsor: null,
  cosponsorCount: 0,
  originChamber: origin,
  actions: [],
  latestAction: null,
  lawNumber: null,
  summaryText: null,
  officialUrl: "https://example.org/",
  sessionEnded: false,
  source: jurisdiction === "us" ? "congress.gov" : "openstates",
  fetchedAt: 0,
});
const st = (reached: StageResult["reached"], outcome: StageResult["outcome"] = null): StageResult => ({ reached, outcome });

describe("stageBar", () => {
  const house = rec("us", "House");
  it.each([
    [house, st(0), 1, "Stage 1 of 5: introduced"],
    [house, st(1), 2, "Stage 2 of 5: in committee"],
    [house, st(2), 3, "Stage 3 of 5: passed the House"],
    [rec("us", "Senate"), st(2), 3, "Stage 3 of 5: passed the Senate"],
    [house, st(3), 4, "Stage 4 of 5: passed the Senate"],
    [house, st(4, "law"), 5, "Stage 5 of 5: became law"],
    [house, st(4, "vetoed"), 5, "Stage 5 of 5: vetoed"],
    [rec("wi", "Assembly"), st(2), 3, "Stage 3 of 5: passed the Assembly"],
    // Agrees with the card's Stage cell (labels.ts): an outcome below the last stage, and no guessed chamber.
    [house, st(1, "failed"), 2, "Stage 2 of 5: did not pass"],
    [house, st(2, "failed"), 3, "Stage 3 of 5: did not pass"],
    [house, st(3, "vetoed"), 4, "Stage 4 of 5: vetoed"],
    [rec("us", null), st(2), 3, "Stage 3 of 5: passed one chamber"],
    [rec("us", null), st(3), 4, "Stage 4 of 5: passed both chambers"],
    [rec("wi", null), st(2), 3, "Stage 3 of 5: passed one chamber"],
  ])("%#", (r, s, filled, label) => {
    expect(stageBar(r, s)).toEqual({ filled, total: 5, label });
  });
});

describe("stageNames", () => {
  it("US House bill", () => {
    expect(stageNames(rec("us", "House"))).toEqual(["Introduced", "Committee", "House vote", "Senate", "President"]);
  });
  it("Wisconsin Senate bill", () => {
    expect(stageNames(rec("wi", "Senate"))).toEqual(["Introduced", "Committee", "Senate vote", "Assembly", "Governor"]);
  });
});
