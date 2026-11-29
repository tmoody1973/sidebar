import { describe, expect, it, vi } from "vitest";
import type { Issues, RelatedJudgment } from "@sidebar/ai";
import type { Member, Votes } from "@sidebar/core";
import { findRelated, type RelatedDeps } from "../src/panel/related";

const MEMBERS: Member[] = [{ id: "F000454", first: "Bill", last: "Foster", nickname: null, full: "Bill Foster", chamber: "House", state: "IL" }];
const page = { title: "Foster bill would bolster tech use to monitor AI financial risks", text: "Story. ".repeat(100) };
const issues = (over: Partial<Issues> = {}): Issues => ({
  topics: ["AI risk monitoring", "financial stress testing"], jurisdiction: "US", lawmakers: [{ name: "Rep. Bill Foster" }], ...over,
});
const FOUND = [
  { billId: "us-119-hr-9902", title: "Federal Naming Standards Act", sponsorId: "F000454" },
  { billId: "us-119-hr-10230", title: "Strengthening Oversight for the Financial Sector Act of 2026", sponsorId: "F000454" },
  { billId: "us-119-s-5358", title: "Financial Artificial Intelligence Risk Reduction Act", sponsorId: null },
  { billId: "us-119-hr-9268", title: "Stop Crypto ATM Scams Act", sponsorId: null },
];
const JUDGE: Record<string, RelatedJudgment> = {
  "Strengthening Oversight for the Financial Sector Act of 2026": "same broad area only",
  "Financial Artificial Intelligence Risk Reduction Act": "same policy",
  "Federal Naming Standards Act": "different",
  "Stop Crypto ATM Scams Act": "different",
};

// Fakes the one-question-for-all-bills judge from a per-title answer.
const judgeEach = (f: (title: string) => { judgment: RelatedJudgment; votes: Votes }) => vi.fn(async ({ titles }: { titles: string[] }) => titles.map(f));

function deps(over: Partial<RelatedDeps> = {}): RelatedDeps {
  return {
    members: MEMBERS,
    findIssues: vi.fn(async () => issues()),
    searchRelated: vi.fn(async () => FOUND),
    judgeRelatedMany: judgeEach((title) => ({ judgment: JUDGE[title] ?? "different", votes: { agree: 2, asked: 2 } })),
    ...over,
  };
}

describe("findRelated", () => {
  it("sends only topics and the matched member ID", async () => {
    const d = deps();
    await findRelated(page, d);
    expect(d.searchRelated).toHaveBeenCalledWith({ jurisdiction: "us", keywords: ["AI risk monitoring", "financial stress testing"], memberIds: ["F000454"] });
  });

  it("judges only bills that share a topic word or come from a named sponsor, and writes reasons from facts", async () => {
    const d = deps();
    const r = await findRelated(page, d);
    expect(r).toEqual({ state: "related", judged: 3, keywords: ["AI risk monitoring", "financial stress testing"], jurisdiction: "us", picks: [
      { billId: "us-119-s-5358", title: "Financial Artificial Intelligence Risk Reduction Act", match: "same policy", reason: "Title and story both mention: financial, risk.", votes: { agree: 2, asked: 2 } },
      { billId: "us-119-hr-10230", title: "Strengthening Oversight for the Financial Sector Act of 2026", match: "same area", reason: "Sponsored by Rep. Bill Foster, who is named in this story. Title and story both mention: financial.", votes: { agree: 2, asked: 2 } },
    ] });
    // The naming bill is from the named sponsor but shares no topic word: judged, then dropped as different.
    // The crypto bill shares no topic word and has no named sponsor: never judged.
    const judged = vi.mocked(d.judgeRelatedMany).mock.calls.flatMap((c) => c[0].titles);
    expect(judged).not.toContain("Stop Crypto ATM Scams Act");
  });

  it("reports Wisconsin as jurisdiction wi", async () => {
    const r = await findRelated(page, deps({ findIssues: vi.fn(async () => issues({ jurisdiction: "Wisconsin" })), searchRelated: vi.fn(async () => []) }));
    expect(r).toMatchObject({ state: "none", reason: "nothing-found", jurisdiction: "wi" });
  });

  it("judges at most four bills, all in one call", async () => {
    const many = Array.from({ length: 15 }, (_, i) => ({ billId: `us-119-hr-${i + 1}`, title: `Financial Risk Act ${i}`, sponsorId: null }));
    const d = deps({ searchRelated: vi.fn(async () => many) });
    await findRelated(page, d);
    expect(d.judgeRelatedMany).toHaveBeenCalledTimes(1);
    expect(vi.mocked(d.judgeRelatedMany).mock.calls[0]![0].titles).toHaveLength(4);
  });

  it("does not match members for Wisconsin stories", async () => {
    const d = deps({ findIssues: vi.fn(async () => issues({ jurisdiction: "Wisconsin" })) });
    await findRelated(page, d);
    expect(d.searchRelated).toHaveBeenCalledWith({ jurisdiction: "wi", keywords: ["AI risk monitoring", "financial stress testing"], memberIds: [] });
  });

  it.each(["other state", "unclear"] as const)("stops without sending anything when the jurisdiction is %s", async (jurisdiction) => {
    const d = deps({ findIssues: vi.fn(async () => issues({ jurisdiction })) });
    expect(await findRelated(page, d)).toEqual({ state: "none", reason: "not-searched", judged: 0, keywords: ["AI risk monitoring", "financial stress testing"], jurisdiction: null });
    expect(d.searchRelated).not.toHaveBeenCalled();
  });

  it("stops without sending anything when there are no topics", async () => {
    const d = deps({ findIssues: vi.fn(async () => issues({ topics: [] })) });
    expect(await findRelated(page, d)).toEqual({ state: "none", reason: "not-searched", judged: 0, keywords: [], jurisdiction: "us" });
    expect(d.searchRelated).not.toHaveBeenCalled();
  });

  it("says how many bills it checked when every bill is judged different", async () => {
    expect(await findRelated(page, deps({ judgeRelatedMany: judgeEach(() => ({ judgment: "different", votes: { agree: 2, asked: 2 } })) }))).toEqual({ state: "none", reason: "none-matched", judged: 3, keywords: ["AI risk monitoring", "financial stress testing"], jurisdiction: "us" });
  });

  it("says the search found nothing when no bill comes back or none is worth judging", async () => {
    expect(await findRelated(page, deps({ searchRelated: vi.fn(async () => []) }))).toEqual({ state: "none", reason: "nothing-found", judged: 0, keywords: ["AI risk monitoring", "financial stress testing"], jurisdiction: "us" });
    const offTopic = [{ billId: "us-119-hr-9268", title: "Stop Crypto ATM Scams Act", sponsorId: null }];
    const d = deps({ searchRelated: vi.fn(async () => offTopic) });
    expect(await findRelated(page, d)).toEqual({ state: "none", reason: "nothing-found", judged: 0, keywords: ["AI risk monitoring", "financial stress testing"], jurisdiction: "us" });
    expect(d.judgeRelatedMany).not.toHaveBeenCalled();
  });

  it("puts stronger agreement first among bills with the same label and score", async () => {
    const two = [
      { billId: "us-119-hr-1", title: "Financial Risk Act", sponsorId: null },
      { billId: "us-119-hr-2", title: "Financial Risk Review Act", sponsorId: null },
    ];
    const d = deps({
      searchRelated: vi.fn(async () => two),
      judgeRelatedMany: judgeEach((title) => ({ judgment: "same broad area only", votes: title === "Financial Risk Act" ? { agree: 2, asked: 3 } : { agree: 2, asked: 2 } })),
    });
    const r = await findRelated(page, d);
    expect(r.state === "related" && r.picks.map((p) => p.billId)).toEqual(["us-119-hr-2", "us-119-hr-1"]);
  });

  it("reports an error, not 'none', when the search fails", async () => {
    expect(await findRelated(page, deps({ searchRelated: vi.fn(async () => Promise.reject(new Error("unavailable"))) }))).toEqual({ state: "error" });
  });
});

describe("findRelated: names stay on the device", () => {
  it("drops any search word that contains a named lawmaker's name", async () => {
    const d = deps({ findIssues: vi.fn(async () => issues({ topics: ["Foster AI bill", "financial risk", "Rep. Foster plan"] })) });
    await findRelated(page, d);
    expect(d.searchRelated).toHaveBeenCalledWith({ jurisdiction: "us", keywords: ["financial risk"], memberIds: ["F000454"] });
  });

  it("sends nothing when every search word was a name", async () => {
    const d = deps({ findIssues: vi.fn(async () => issues({ topics: ["Bill Foster"] })) });
    expect(await findRelated(page, d)).toMatchObject({ state: "none", reason: "not-searched", keywords: [], jurisdiction: "us" });
    expect(d.searchRelated).not.toHaveBeenCalled();
  });
});

