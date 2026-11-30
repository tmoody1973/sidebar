import { describe, expect, it } from "vitest";
import type { BillAction, BillRecord } from "@sidebar/core";
import { chamberLabel, changeLine, docketCsv, filterRows, groupRows, shortDate, stageAsOf, stageKey, type DocketRow } from "../src/docket/rows";

const NOW = new Date(2026, 10, 30);
const act = (date: string, text: string, classification: string[] = []): BillAction => ({ date, text, code: null, classification, chamber: null });

function rec(over: Partial<BillRecord> & { billId: string; displayNumber: string; title: string }): BillRecord {
  const actions = over.actions ?? [act("2025-03-04", "Introduced in House")];
  const last = actions[actions.length - 1]!;
  return {
    jurisdiction: over.billId.startsWith("us-") ? "us" : "wi",
    congressOrSession: over.billId.startsWith("us-") ? 119 : 2025,
    shortTitle: null,
    otherTitles: [],
    policyArea: null,
    sponsor: null,
    cosponsorCount: null,
    originChamber: "House",
    actions,
    latestAction: { date: last.date, text: last.text },
    lawNumber: null,
    summaryText: null,
    officialUrl: "https://example.gov/x",
    sessionEnded: false,
    source: over.billId.startsWith("us-") ? "congress.gov" : "openstates",
    fetchedAt: 0,
    ...over,
  };
}
const entry = (billId: string, date: string | null = null, text: string | null = null) => ({ billId, lastSeenActionDate: date, lastSeenActionText: text });

const hr1234 = rec({ billId: "us-119-hr-1234", displayNumber: "H.R. 1234", title: "Insulin Price Cap Act", policyArea: "Health", actions: [act("2025-03-04", "Introduced in House"), act("2026-11-19", "Reported by the Committee on Energy and Commerce")] });
const s456 = rec({ billId: "us-119-s-456", displayNumber: "S. 456", title: "Prescription Price Transparency Act", originChamber: "Senate", policyArea: "Health", actions: [act("2025-10-02", "Introduced in Senate")] });
const hr2210 = rec({ billId: "us-119-hr-2210", displayNumber: "H.R. 2210", title: "School Meals Expansion Act", policyArea: "Education", actions: [act("2025-09-14", "Introduced in House")] });
const ab50 = rec({ billId: "wi-2025-ab-50", displayNumber: "AB 50", title: "Notice period for rent increases", originChamber: "Assembly", actions: [act("2026-02-20", "Referred to committee on Housing and Real Estate", ["referral-committee"]), act("2026-11-24", "Public hearing held")] });

const rows: DocketRow[] = [
  { entry: entry("us-119-hr-1234"), record: hr1234 },
  { entry: entry("us-119-s-456"), record: s456 },
  { entry: entry("us-119-hr-2210"), record: hr2210 },
  { entry: entry("wi-2025-ab-50"), record: ab50 },
  { entry: entry("wi-2025-sb-212"), record: null },
];

describe("shortDate", () => {
  it("writes the year only for other years", () => {
    expect(shortDate("2026-11-19", NOW)).toBe("Nov 19");
    expect(shortDate("2025-10-02", NOW)).toBe("Oct 2, 2025");
  });
  it("is empty for null or malformed input", () => {
    expect(shortDate(null, NOW)).toBe("");
    expect(shortDate("soon", NOW)).toBe("");
  });
});

describe("chamberLabel", () => {
  it("names the chamber", () => {
    expect(chamberLabel(hr1234)).toBe("U.S. House");
    expect(chamberLabel(s456)).toBe("U.S. Senate");
    expect(chamberLabel(ab50)).toBe("Wisconsin Assembly");
    expect(chamberLabel({ ...ab50, originChamber: null })).toBe("Wisconsin Legislature");
  });
});

describe("filterRows", () => {
  const all = { query: "", place: "all", stage: "any" } as const;
  it("finds a bill by a number typed without punctuation", () => {
    expect(filterRows(rows, { ...all, query: "hr1234" }).map((r) => r.entry.billId)).toEqual(["us-119-hr-1234"]);
  });
  it("finds a bill by title", () => {
    expect(filterRows(rows, { ...all, query: "INSULIN" }).map((r) => r.entry.billId)).toEqual(["us-119-hr-1234"]);
  });
  it("finds a failed lookup by number", () => {
    expect(filterRows(rows, { ...all, query: "sb212" }).map((r) => r.entry.billId)).toEqual(["wi-2025-sb-212"]);
  });
  it("keeps only Wisconsin ids, including a failed lookup", () => {
    expect(filterRows(rows, { ...all, place: "wi" }).map((r) => r.entry.billId)).toEqual(["wi-2025-ab-50", "wi-2025-sb-212"]);
    expect(filterRows(rows, { ...all, place: "us" })).toHaveLength(3);
  });
  it("drops a failed lookup when a stage is chosen", () => {
    const got = filterRows(rows, { ...all, stage: "committee" }).map((r) => r.entry.billId);
    expect(got).toEqual(["us-119-hr-1234", "wi-2025-ab-50"]);
  });
});

describe("stageKey", () => {
  it("maps stage results to keys", () => {
    expect(stageKey({ reached: 0, outcome: null })).toBe("introduced");
    expect(stageKey({ reached: 2, outcome: null })).toBe("one-chamber");
    expect(stageKey({ reached: 3, outcome: null })).toBe("both-chambers");
    expect(stageKey({ reached: 4, outcome: null })).toBe("law");
    expect(stageKey({ reached: 1, outcome: "vetoed" })).toBe("vetoed");
    expect(stageKey({ reached: 1, outcome: "failed" })).toBe("failed");
  });
});

describe("groupRows", () => {
  it("groups by official policy area, A to Z, with no topic last, newest action first", () => {
    const groups = groupRows(rows);
    expect(groups.map((g) => g.topic)).toEqual(["Education", "Health", "No official topic"]);
    expect(groups[1]!.rows.map((r) => r.entry.billId)).toEqual(["us-119-hr-1234", "us-119-s-456"]);
    expect(groups[2]!.rows.map((r) => r.entry.billId)).toEqual(["wi-2025-ab-50", "wi-2025-sb-212"]);
  });
});

describe("changeLine", () => {
  it("says a stage moved", () => {
    const e = entry("us-119-hr-1234", "2025-03-04", "Introduced in House");
    expect(changeLine(e, hr1234, NOW)).toBe("Moved: Introduced → Reported by committee, Nov 19");
  });
  it("says what is new when the stage is the same", () => {
    const e = entry("wi-2025-ab-50", "2026-02-20", "Referred to committee on Housing and Real Estate");
    expect(changeLine(e, ab50, NOW)).toBe("New: Public hearing held, Nov 24");
  });
  it("is null when nothing changed", () => {
    expect(changeLine(entry("us-119-s-456", "2025-10-02", "Introduced in Senate"), s456, NOW)).toBeNull();
  });
  it("cuts a long official text at 120 characters", () => {
    const long = "x".repeat(300);
    const r = rec({ billId: "wi-2025-ab-9", displayNumber: "AB 9", title: "T", actions: [act("2026-01-01", "Introduced", ["introduction"]), act("2026-11-01", long)] });
    const line = changeLine(entry("wi-2025-ab-9", "2026-01-01", "Introduced"), r, NOW)!;
    expect(line).toBe(`New: ${"x".repeat(120)}…, Nov 1`);
  });
  it("counts the stage from the actions on or before the last-seen date", () => {
    expect(stageAsOf(hr1234, "2025-03-04")).toEqual({ reached: 0, outcome: null });
    expect(stageAsOf(hr1234, "2026-11-19").reached).toBe(1);
  });
});

describe("docketCsv", () => {
  const csv = docketCsv(rows);
  const lines = csv.replace(/^﻿/, "").trimEnd().split("\r\n");
  it("has the exact header", () => {
    expect(lines[0]).toBe("Bill,Title,Where,Stage,Last action date,Last action,Topic,Official record");
  });
  it("writes a failed lookup with its number and the plain title", () => {
    const failed = lines.find((l) => l.startsWith("SB 212"))!;
    expect(failed).toContain("Could not reach the official record");
  });
  it("has one line per saved bill", () => {
    expect(lines).toHaveLength(6);
  });
});
