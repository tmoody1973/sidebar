import { describe, expect, it, vi } from "vitest";
import type { Issues } from "@sidebar/ai";
import type { Member } from "@sidebar/core";
import { findRelated, type RelatedDeps } from "../src/panel/related";

const MEMBERS: Member[] = [{ id: "F000454", first: "Bill", last: "Foster", nickname: null, full: "Bill Foster", chamber: "House", state: "IL" }];
const page = { title: "Foster bill would bolster tech use to monitor AI financial risks", text: "Story. ".repeat(100) };
const issues = (over: Partial<Issues> = {}): Issues => ({
  topics: ["artificial intelligence", "financial risk"], jurisdiction: "US", lawmakers: [{ name: "Rep. Bill Foster", chamber: "House", state: "IL" }], ...over,
});
const found = [{ billId: "us-119-hr-10230", title: "Strengthening Oversight for the Financial Sector Act of 2026" }];

function deps(over: Partial<RelatedDeps> = {}): RelatedDeps {
  return {
    members: MEMBERS,
    findIssues: vi.fn(async () => issues()),
    searchRelated: vi.fn(async () => found),
    rankRelated: vi.fn(async () => [{ ...found[0]!, reason: "Both are about AI risk in finance." }]),
    ...over,
  };
}

describe("findRelated", () => {
  it("sends only topics and the matched member ID, then ranks on device", async () => {
    const d = deps();
    expect(await findRelated(page, d)).toEqual({ state: "related", picks: [{ ...found[0], reason: "Both are about AI risk in finance." }] });
    expect(d.searchRelated).toHaveBeenCalledWith({ jurisdiction: "us", keywords: ["artificial intelligence", "financial risk"], memberIds: ["F000454"] });
    expect(d.rankRelated).toHaveBeenCalledWith({ headline: page.title, text: page.text, candidates: found });
  });

  it("does not match members for Wisconsin stories", async () => {
    const d = deps({ findIssues: vi.fn(async () => issues({ jurisdiction: "Wisconsin" })) });
    await findRelated(page, d);
    expect(d.searchRelated).toHaveBeenCalledWith({ jurisdiction: "wi", keywords: ["artificial intelligence", "financial risk"], memberIds: [] });
  });

  it.each(["other state", "unclear"] as const)("stops without sending anything when the jurisdiction is %s", async (jurisdiction) => {
    const d = deps({ findIssues: vi.fn(async () => issues({ jurisdiction })) });
    expect(await findRelated(page, d)).toEqual({ state: "none" });
    expect(d.searchRelated).not.toHaveBeenCalled();
  });

  it("stops without sending anything when there are no topics", async () => {
    const d = deps({ findIssues: vi.fn(async () => issues({ topics: [] })) });
    expect(await findRelated(page, d)).toEqual({ state: "none" });
    expect(d.searchRelated).not.toHaveBeenCalled();
  });

  it("says none when the ranking keeps nothing", async () => {
    expect(await findRelated(page, deps({ rankRelated: vi.fn(async () => []) }))).toEqual({ state: "none" });
  });

  it("reports an error, not 'none', when the search fails", async () => {
    expect(await findRelated(page, deps({ searchRelated: vi.fn(async () => Promise.reject(new Error("unavailable"))) }))).toEqual({ state: "error" });
  });
});
