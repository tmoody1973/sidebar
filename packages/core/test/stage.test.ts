import { describe, expect, it } from "vitest";
import { fromCongressGov, fromOpenStates, type BillAction, type BillRecord } from "../src/record";
import { stageFromRecord } from "../src/stage";
import { fixture } from "./load";

const NOW = new Date("2026-11-28T12:00:00Z");

const federal = (origin: "House" | "Senate", actions: Partial<BillAction>[], lawNumber: string | null = null): BillRecord => ({
  billId: "us-119-hr-9",
  jurisdiction: "us",
  congressOrSession: 119,
  displayNumber: "H.R. 9",
  title: "Example Act",
  shortTitle: null,
  otherTitles: [],
  sponsor: null,
  cosponsorCount: 0,
  originChamber: origin,
  actions: actions.map((a) => ({ date: "2026-01-01", text: "", code: null, classification: [], chamber: null, ...a })),
  latestAction: null,
  lawNumber,
  summaryText: null,
  officialUrl: "https://www.congress.gov/",
  sessionEnded: false,
  source: "congress.gov",
  fetchedAt: 0,
});

describe("stageFromRecord: federal", () => {
  it("H.R. 1 became law", () => {
    const r = fromCongressGov(fixture("congress-hr1.json"), fixture("congress-hr1-actions.json"), fixture("congress-hr1-summaries.json"), fixture("congress-hr1-cosponsors.json"), NOW);
    expect(stageFromRecord(r)).toEqual({ reached: 4, outcome: "law" });
  });

  it("introduced only", () => {
    expect(stageFromRecord(federal("House", [{ text: "Introduced in House", code: "Intro-H" }]))).toEqual({ reached: 0, outcome: null });
  });

  it("reported by committee", () => {
    expect(stageFromRecord(federal("House", [{ text: "Reported by the Committee on Energy and Commerce.", code: "H12200" }, { code: "1010", text: "x" }]))).toEqual({ reached: 1, outcome: null });
  });

  it("reads an uncoded Senate passage from its text", () => {
    const r = federal("House", [{ text: "Passed Senate with an amendment by Yea-Nay Vote. 51 - 50.", code: null }]);
    expect(stageFromRecord(r).reached).toBeGreaterThanOrEqual(3);
  });

  it("maps chambers from the origin: a Senate bill passing the Senate is the first chamber", () => {
    expect(stageFromRecord(federal("Senate", [{ code: "17000", text: "Passed Senate" }])).reached).toBe(2);
    expect(stageFromRecord(federal("Senate", [{ code: "17000", text: "x" }, { code: "8000", text: "x" }])).reached).toBe(3);
  });

  it("a veto", () => {
    expect(stageFromRecord(federal("House", [{ text: "Vetoed by President.", code: null }, { code: "28000", text: "x" }]))).toEqual({ reached: 3, outcome: "vetoed" });
  });

  it("a law number alone means law", () => {
    expect(stageFromRecord(federal("House", [], "119-5"))).toEqual({ reached: 4, outcome: "law" });
  });
});

describe("stageFromRecord: Wisconsin", () => {
  it("AB 50 failed", () => {
    const r = fromOpenStates((fixture("openstates-wi-2025-ab50.json") as { results: unknown[] }).results[0], "2026-05-25", NOW);
    expect(stageFromRecord(r).outcome).toBe("failed");
  });

  it("passage by the other chamber is the second chamber", () => {
    const wi: BillRecord = {
      ...federal("House", []),
      jurisdiction: "wi",
      originChamber: "Assembly",
      actions: [
        { date: "2025-03-01", text: "Passed", code: null, classification: ["passage"], chamber: "Assembly" },
        { date: "2025-04-01", text: "Concurred in", code: null, classification: ["passage"], chamber: "Senate" },
      ],
    };
    expect(stageFromRecord(wi)).toEqual({ reached: 3, outcome: null });
  });
});
