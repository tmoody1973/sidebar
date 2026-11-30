import { describe, expect, it } from "vitest";
import { fromCongressGov, fromOpenStates, stripHtml, wisconsinAnalysis } from "../src/record";
import { fixture, fixtureText } from "./load";

const NOW = new Date("2026-11-28T12:00:00Z");
const hr1 = () =>
  fromCongressGov(fixture("congress-hr1.json"), fixture("congress-hr1-actions.json"), fixture("congress-hr1-summaries.json"), fixture("congress-hr1-cosponsors.json"), NOW);

describe("fromCongressGov", () => {
  it("normalises H.R. 1 (119th)", () => {
    const r = hr1();
    expect(r).toMatchObject({
      billId: "us-119-hr-1",
      jurisdiction: "us",
      congressOrSession: 119,
      displayNumber: "H.R. 1",
      lawNumber: "119-21",
      originChamber: "House",
      officialUrl: "https://www.congress.gov/bill/119th-congress/house-bill/1",
      cosponsorCount: 0,
      sessionEnded: false,
      source: "congress.gov",
      latestAction: { date: "2025-07-04", text: "Became Public Law No: 119-21." },
    });
    expect(r.sponsor).toEqual({ name: "Rep. Jodey C. Arrington", party: "Republican", state: "TX", district: "19", url: null });
    expect(r.actions.length).toBe(59);
    expect(r.actions[0]).toEqual({ date: "2025-07-04", text: "Became Public Law No: 119-21.", code: "E40000", classification: ["President"], chamber: null });
  });

  it("keeps the popular and short titles and picks the popular one as the short title", () => {
    const r = fromCongressGov(fixture("congress-hr1.json"), fixture("congress-hr1-actions.json"), fixture("congress-hr1-summaries.json"), fixture("congress-hr1-cosponsors.json"), NOW, fixture("congress-hr1-titles.json"));
    expect(r.shortTitle).toBe("One Big Beautiful Bill Act");
    expect(r.otherTitles).toContain("One Big Beautiful Bill Act");
    expect(r.otherTitles).not.toContain(r.title);
    expect(new Set(r.otherTitles).size).toBe(r.otherTitles.length);
  });

  it("has no short title and an empty list when titles were not fetched", () => {
    expect(hr1()).toMatchObject({ shortTitle: null, otherTitles: [] });
  });

  it("uses the most recent summary with HTML stripped", () => {
    const r = hr1();
    expect(r.summaryText).not.toBeNull();
    expect(r.summaryText).not.toMatch(/<\/?[a-z][^>]*>/i);
    expect(r.summaryText!.length).toBeGreaterThan(24_000);
  });

  it("decodes entities without leaving tags", () => {
    expect(stripHtml("<p>A &lt; B &amp; C&nbsp;D</p>")).toBe("A < B & C D");
  });

  it("marks a placeholder bill with no actions", () => {
    const r = fromCongressGov(fixture("congress-hr2-119.json"), { actions: [] }, { summaries: [] }, { pagination: { count: 0 } }, NOW);
    expect(r).toMatchObject({ billId: "us-119-hr-2", title: "Reserved for the Speaker.", actions: [], latestAction: null, summaryText: null });
  });

  it("marks an earlier Congress as ended", () => {
    const bill = fixture("congress-hr2-119.json") as { bill: Record<string, unknown> };
    const r = fromCongressGov({ bill: { ...bill.bill, congress: 118 } }, { actions: [] }, { summaries: [] }, { pagination: { count: 0 } }, NOW);
    expect(r.sessionEnded).toBe(true);
  });
});

describe("fromOpenStates", () => {
  const ab50 = () => fromOpenStates((fixture("openstates-wi-2025-ab50.json") as { results: unknown[] }).results[0], "2026-05-25", NOW);

  it("normalises Wisconsin AB 50 (2025)", () => {
    expect(ab50()).toMatchObject({
      billId: "wi-2025-ab-50",
      jurisdiction: "wi",
      congressOrSession: 2025,
      displayNumber: "AB 50",
      originChamber: "Assembly",
      officialUrl: "https://docs.legis.wisconsin.gov/2025/proposals/reg/asm/bill/ab50",
      lawNumber: null,
      sessionEnded: true,
      source: "openstates",
      latestAction: { date: "2026-03-23", text: "Failed to pass pursuant to Senate Joint Resolution 1" },
    });
  });

  it("sponsor null when absent", () => {
    const r = ab50();
    expect(r.sponsor).toBeNull();
    expect(r.cosponsorCount).toBeNull();
    expect(r.summaryText).toBeNull();
  });

  it("maps a Wisconsin sponsor with full name, role, party and district (AB 300)", () => {
    const raw = (fixture("openstates-wi-2025-ab300.json") as { results: unknown[] }).results[0];
    const r = fromOpenStates(raw, "2026-05-25", NOW);
    expect(r.billId).toBe("wi-2025-ab-300");
    expect(r.sponsor).toEqual({ name: "Rep. Todd Novak", party: "Republican", state: "WI", district: "51", url: null });
    expect(r.cosponsorCount).toBe(15);
  });

  it("keeps the session open before its end date", () => {
    const raw = (fixture("openstates-wi-2025-ab50.json") as { results: unknown[] }).results[0];
    expect(fromOpenStates(raw, "2026-05-25", new Date("2026-02-01T12:00:00Z")).sessionEnded).toBe(false);
  });
});

describe("wisconsinAnalysis", () => {
  it("takes the Legislative Reference Bureau analysis from the bill text page", () => {
    const a = wisconsinAnalysis(fixtureText("wi-ab840-text.html"))!;
    expect(a.startsWith("This bill establishes the following requirements related to data centers")).toBe(true);
    expect(a).not.toContain("The people of the state of Wisconsin");
    expect(a).not.toMatch(/[<>]/);
    expect(a.length).toBeLessThanOrEqual(8000);
  });

  it("returns null when the page has no analysis", () => {
    expect(wisconsinAnalysis("<html><body>Not found</body></html>")).toBeNull();
  });
});

describe("policyArea", () => {
  it("fromCongressGov keeps the official Congress.gov policy area", () => {
    expect(hr1().policyArea).toBe("Economics and Public Finance");
  });
  it("fromOpenStates has no official policy area", () => {
    const ab50 = fromOpenStates((fixture("openstates-wi-2025-ab50.json") as { results: unknown[] }).results[0], "2026-05-25", NOW);
    expect(ab50.policyArea).toBeNull();
  });
});
