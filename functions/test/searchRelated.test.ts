import { describe, expect, it, vi } from "vitest";
import { searchRelatedHandler, type RelatedDeps } from "../src/searchRelated";

const NOW = new Date("2026-11-28T12:00:00Z");
const sponsored = { sponsoredLegislation: [
  { congress: 119, type: "HR", number: "10230", title: "Strengthening Oversight for the Financial Sector Act of 2026", latestAction: { actionDate: "2026-09-02" } },
  { congress: 118, type: "HR", number: "5", title: "An old bill", latestAction: { actionDate: "2024-01-01" } },
] };
const govinfo = { results: [
  { packageId: "BILLS-119s5358is", title: "Financial Artificial Intelligence Risk Reduction Act; FAIRR Act" },
  { packageId: "BILLS-119s5358rs", title: "Financial Artificial Intelligence Risk Reduction Act" },
  { packageId: "BILLS-119hr10230ih", title: "Strengthening Oversight for the Financial Sector Act of 2026" },
] };

function deps(over: Partial<RelatedDeps> = {}): RelatedDeps {
  return {
    keys: { congress: "CONGRESS-KEY-123", openStates: "OS-KEY-456" },
    now: () => NOW,
    allowFetch: () => true,
    memberCache: { get: vi.fn(async () => null), set: vi.fn(async () => {}) },
    fetchJson: vi.fn(async (url: string) => {
      if (url.includes("/sponsored-legislation")) return { status: 200, body: sponsored };
      if (url.includes("api.govinfo.gov/search")) return { status: 200, body: govinfo };
      if (url.includes("v3.openstates.org/bills")) return { status: 200, body: { results: [{ identifier: "SB 969", title: "Relating to: nondisclosure agreements and data centers." }, { identifier: "AR 4", title: "A resolution" }] } };
      return { status: 404, body: {} };
    }),
    ...over,
  };
}
const call = (d: RelatedDeps, data: unknown) => searchRelatedHandler(data, "user-1", d);

const HOUR = 3_600_000;
const memberCalls = (d: RelatedDeps) => vi.mocked(d.fetchJson).mock.calls.filter((c) => c[0].includes("/sponsored-legislation"));
const US = { jurisdiction: "us", keywords: ["financial"], memberIds: ["F000454"] };
const CACHED = [{ billId: "us-119-hr-10230", title: "Strengthening Oversight for the Financial Sector Act of 2026", sponsorId: "F000454" }];

describe("searchRelatedHandler: member list cache", () => {
  it("uses a member's stored list for up to 24 hours without asking Congress.gov", async () => {
    const d = deps({ memberCache: { get: vi.fn(async () => ({ bills: CACHED, fetchedAt: NOW.getTime() - 23 * HOUR })), set: vi.fn(async () => {}) } });
    const r = await call(d, US);
    expect(r[0]).toEqual(CACHED[0]);
    expect(memberCalls(d)).toHaveLength(0);
    expect(d.memberCache.get).toHaveBeenCalledWith("F000454-119");
  });

  it("fetches and stores a missing list: current-Congress bills only, with the fetch time", async () => {
    const d = deps();
    await call(d, US);
    expect(memberCalls(d)).toHaveLength(1);
    expect(d.memberCache.set).toHaveBeenCalledWith("F000454-119", { bills: CACHED, fetchedAt: NOW.getTime() });
  });

  it("fetches again when the stored list is older than 24 hours", async () => {
    const d = deps({ memberCache: { get: vi.fn(async () => ({ bills: [], fetchedAt: NOW.getTime() - 25 * HOUR })), set: vi.fn(async () => {}) } });
    expect((await call(d, US))[0]).toEqual(CACHED[0]);
    expect(memberCalls(d)).toHaveLength(1);
  });

  it("still searches when the cache cannot be read or written", async () => {
    const d = deps({ memberCache: { get: vi.fn(async () => { throw new Error("firestore down"); }), set: vi.fn(async () => { throw new Error("firestore down"); }) } });
    expect((await call(d, US))[0]).toEqual(CACHED[0]);
  });

  it("gives each search source a 4 s first attempt", async () => {
    const d = deps();
    await call(d, US);
    const inits = vi.mocked(d.fetchJson).mock.calls.map((c) => c[1]?.timeoutMs);
    expect(inits.length).toBeGreaterThan(1);
    expect(inits.every((t) => t === 4000)).toBe(true);
  });
});

describe("searchRelatedHandler", () => {
  it("merges the member's current bills with the keyword search, one entry per bill", async () => {
    const d = deps();
    const r = await call(d, { jurisdiction: "us", keywords: ["artificial intelligence", "financial"], memberIds: ["F000454"] });
    expect(r).toEqual([
      { billId: "us-119-hr-10230", title: "Strengthening Oversight for the Financial Sector Act of 2026", sponsorId: "F000454" },
      { billId: "us-119-s-5358", title: "Financial Artificial Intelligence Risk Reduction Act; FAIRR Act", sponsorId: null },
    ]);
    const govCall = vi.mocked(d.fetchJson).mock.calls.find((c) => c[0].includes("govinfo"))!;
    expect(String(govCall[1]?.body)).toContain('collection:BILLS AND congress:119 AND (\\"artificial intelligence\\" AND \\"financial\\")');
  });

  it("searches Open States for Wisconsin and keeps only bills and joint resolutions", async () => {
    const d = deps();
    const r = await call(d, { jurisdiction: "wi", keywords: ["data centers"], memberIds: [] });
    expect(r).toEqual([{ billId: "wi-2025-sb-969", title: "Relating to: nondisclosure agreements and data centers.", sponsorId: null }]);
    expect(vi.mocked(d.fetchJson).mock.calls[0]![0]).toContain("session=2025");
  });

  it("retries GovInfo with OR when AND finds nothing", async () => {
    const d = deps({ fetchJson: vi.fn(async (_url: string, init?: { body?: string }) => ({ status: 200, body: String(init?.body).includes(" OR ") ? govinfo : { results: [] } })) });
    expect(await call(d, { jurisdiction: "us", keywords: ["a word", "another"], memberIds: [] })).toHaveLength(2);
  });

  it.each([
    [{ jurisdiction: "us", keywords: [], memberIds: [] }],
    [{ jurisdiction: "tx", keywords: ["x y"], memberIds: [] }],
    [{ jurisdiction: "us", keywords: ['bad") OR collection:*'], memberIds: [] }],
    [{ jurisdiction: "us", keywords: ["ok"], memberIds: ["not-an-id"] }],
    [{ jurisdiction: "us", keywords: ["a", "b", "c", "d", "e", "f"], memberIds: [] }],
  ])("rejects bad input before any request: %j", async (data) => {
    const d = deps();
    await expect(call(d, data)).rejects.toMatchObject({ code: "invalid-argument" });
    expect(d.fetchJson).not.toHaveBeenCalled();
  });

  it("requires sign-in and respects the rate limit", async () => {
    await expect(searchRelatedHandler({ jurisdiction: "us", keywords: ["x"], memberIds: [] }, undefined, deps())).rejects.toMatchObject({ code: "unauthenticated" });
    await expect(call(deps({ allowFetch: () => false }), { jurisdiction: "us", keywords: ["x"], memberIds: [] })).rejects.toMatchObject({ code: "resource-exhausted" });
  });

  it("never puts a key in an error", async () => {
    const d = deps({ fetchJson: vi.fn(async () => ({ status: 500, body: null })) });
    const error = await call(d, { jurisdiction: "us", keywords: ["x"], memberIds: [] }).catch((e: unknown) => e);
    expect(JSON.stringify(error)).not.toContain("KEY-");
  });
});

describe("searchRelatedHandler: thin GovInfo results", () => {
  it("adds OR results when AND finds fewer than five", async () => {
    const d = deps({ fetchJson: vi.fn(async (url: string, init?: { body?: string }) => {
      if (!url.includes("govinfo")) return { status: 404, body: {} };
      return String(init?.body).includes(" OR ")
        ? { status: 200, body: govinfo }
        : { status: 200, body: { results: [{ packageId: "BILLS-119hres1642ih", title: "Expressing the sense of the House" }] } };
    }) });
    const r = await call(d, { jurisdiction: "us", keywords: ["artificial intelligence", "financial risk"], memberIds: [] });
    expect(r.map((b) => b.billId)).toEqual(["us-119-hres-1642", "us-119-s-5358", "us-119-hr-10230"]);
  });
});

