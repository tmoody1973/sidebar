import { describe, expect, it } from "vitest";
import { fromCongressGov, fromOpenStates, type BillAction, type BillRecord } from "../src/record";
import { HISTORY_CAP, historyMayBeCut, historyRows, stageDates } from "../src/history";
import { fixture } from "./load";

const NOW = new Date("2026-11-28T12:00:00Z");
const hr1 = () => fromCongressGov(fixture("congress-hr1.json"), fixture("congress-hr1-actions.json"), fixture("congress-hr1-summaries.json"), fixture("congress-hr1-cosponsors.json"), NOW);
const ab50 = () => fromOpenStates((fixture("openstates-wi-2025-ab50.json") as { results: unknown[] }).results[0], "2026-05-25", NOW);

const bill = (actions: Partial<BillAction>[], over: Partial<BillRecord> = {}): BillRecord => ({
  billId: "us-119-hr-9",
  jurisdiction: "us",
  congressOrSession: 119,
  displayNumber: "H.R. 9",
  title: "Example Act",
  shortTitle: null,
  otherTitles: [],
  sponsor: null,
  cosponsorCount: 0,
  originChamber: "House",
  actions: actions.map((a) => ({ date: "2026-01-01", text: "x", code: null, classification: [], chamber: null, ...a })),
  latestAction: null,
  lawNumber: null,
  summaryText: null,
  officialUrl: "https://www.congress.gov/",
  sessionEnded: false,
  source: "congress.gov",
  fetchedAt: 0,
  ...over,
});

describe("stageDates", () => {
  it("H.R. 1: the earliest action that marks each stage", () => {
    expect(stageDates(hr1())).toEqual({ reachedOn: ["2025-05-20", "2025-05-20", "2025-05-22", "2025-07-01", "2025-07-04"], outcomeOn: "2025-07-04" });
  });

  it("AB 50: introduced and referred the same day, then failed", () => {
    expect(stageDates(ab50())).toEqual({ reachedOn: ["2025-02-18", "2025-02-18", null, null, null], outcomeOn: "2026-03-23" });
  });

  it("a stage reached without its own action has no date (no borrowed date)", () => {
    const r = bill([
      { date: "2026-02-01", text: "Introduced in House" },
      { date: "2026-03-01", text: "Reported an original measure", code: "1010" },
      { date: "2026-04-01", text: "Passed House", code: "8000" },
    ]);
    expect(stageDates(r).reachedOn).toEqual(["2026-02-01", "2026-03-01", "2026-04-01", null, null]);
    const skipped = bill([{ date: "2026-02-01", text: "Introduced" }, { date: "2026-04-01", text: "Passed House", code: "8000" }]);
    expect(stageDates(skipped).reachedOn).toEqual(["2026-02-01", null, "2026-04-01", null, null]);
  });

  it("a law number with no law action has no law date", () => {
    const r = bill([{ date: "2026-02-01", text: "Introduced" }], { lawNumber: "119-5" });
    expect(stageDates(r)).toEqual({ reachedOn: ["2026-02-01", null, null, null, null], outcomeOn: null });
  });

  it("ignores actions with no date and returns nulls for no actions", () => {
    expect(stageDates(bill([])).reachedOn).toEqual([null, null, null, null, null]);
    expect(stageDates(bill([{ date: "", text: "Introduced" }])).reachedOn[0]).toBeNull();
  });
});

describe("historyRows", () => {
  it("H.R. 1: newest first, exact duplicates once", () => {
    const rows = historyRows(hr1());
    expect(rows).toHaveLength(55);
    expect(rows[0]!.date).toBe("2025-07-04");
    expect(rows.filter((x) => x.text === "Became Public Law No: 119-21.")).toHaveLength(1);
    for (let i = 1; i < rows.length; i++) expect(rows[i - 1]!.date >= rows[i]!.date).toBe(true);
  });

  it("Open States is oldest first: reversed, same-day rows in reverse order", () => {
    const r = ab50();
    const rows = historyRows(r);
    expect(rows[0]!.date).toBe("2026-03-23");
    const sameDay = r.actions.filter((a) => a.date === "2025-07-02").map((a) => a.text);
    expect(rows.filter((x) => x.date === "2025-07-02").map((x) => x.text)).toEqual([...new Set(sameDay)].reverse());
  });

  it("an action with an empty date sorts last; empty text is dropped", () => {
    const rows = historyRows(bill([{ date: "", text: "No date" }, { date: "2026-01-01", text: "Dated" }, { date: "2026-02-01", text: "" }]));
    expect(rows.map((x) => x.text)).toEqual(["Dated", "No date"]);
  });
});

describe("historyMayBeCut", () => {
  it("is true only for a Congress.gov record holding exactly the cap", () => {
    const many = (n: number, over: Partial<BillRecord> = {}) => bill(Array.from({ length: n }, (_, i) => ({ text: `a${i}` })), over);
    expect(historyMayBeCut(many(HISTORY_CAP))).toBe(true);
    expect(historyMayBeCut(many(HISTORY_CAP - 1))).toBe(false);
    expect(historyMayBeCut(many(HISTORY_CAP, { source: "openstates", jurisdiction: "wi" }))).toBe(false);
  });
});
