import { describe, expect, it, vi } from "vitest";
import { createTtlCache, lookupBillHandler, type LookupDeps } from "../src/lookupBill";
import { fixture, fixtureText } from "../../packages/core/test/load";

const KEYS = { congress: "CONGRESS-KEY-123", openStates: "OPENSTATES-KEY-456" };
const NOW = new Date("2026-11-28T12:00:00Z");
const HOUR = 3_600_000;

function deps(over: Partial<LookupDeps> = {}): LookupDeps & { store: Map<string, unknown> } {
  const store = new Map<string, unknown>();
  return {
    store,
    keys: KEYS,
    now: () => NOW,
    allowFetch: () => true,
    cache: { get: async (id) => (store.get(id) as never) ?? null, set: async (id, r) => void store.set(id, r) },
    fetchJson: vi.fn(async (url: string) => {
      if (url.includes("/actions")) return { status: 200, body: fixture("congress-hr1-actions.json") };
      if (url.includes("/summaries")) return { status: 200, body: fixture("congress-hr1-summaries.json") };
      if (url.includes("/cosponsors")) return { status: 200, body: fixture("congress-hr1-cosponsors.json") };
      if (url.includes("/titles")) return { status: 200, body: fixture("congress-hr1-titles.json") };
      if (url.includes("api.congress.gov")) return { status: 200, body: fixture("congress-hr1.json") };
      if (url.includes("/jurisdictions/")) return { status: 200, body: { legislative_sessions: [{ identifier: "2025", end_date: "2026-05-25" }] } };
      if (url.includes("v3.openstates.org/bills")) return { status: 200, body: fixture("openstates-wi-2025-ab50.json") };
      return { status: 404, body: {} };
    }),
    fetchText: vi.fn(async () => fixtureText("wi-ab840-text.html")),
    wiSessions: (load) => load(),
    ...over,
  };
}

const call = (d: LookupDeps, billId: unknown) => lookupBillHandler({ billId }, "user-1", d);

describe("lookupBillHandler", () => {
  it("rejects a malformed bill ID before any request", async () => {
    const d = deps();
    await expect(call(d, "us-118-hr-2; x")).rejects.toMatchObject({ code: "invalid-argument" });
    await expect(call(d, 42)).rejects.toMatchObject({ code: "invalid-argument" });
    expect(d.fetchJson).not.toHaveBeenCalled();
  });

  it("requires sign-in", async () => {
    const d = deps();
    await expect(lookupBillHandler({ billId: "us-119-hr-1" }, undefined, d)).rejects.toMatchObject({ code: "unauthenticated" });
    expect(d.fetchJson).not.toHaveBeenCalled();
  });

  it("fetches and caches a federal bill", async () => {
    const d = deps();
    const r = await call(d, "us-119-hr-1");
    expect(r).toMatchObject({ billId: "us-119-hr-1", lawNumber: "119-21", fetchedAt: NOW.getTime(), shortTitle: "One Big Beautiful Bill Act" });
    expect(d.store.get("us-119-hr-1")).toEqual(r);
    const urls = vi.mocked(d.fetchJson).mock.calls.map((c) => c[0]);
    expect(urls.some((u) => u.startsWith("https://api.congress.gov/v3/bill/119/hr/1?"))).toBe(true);
  });

  it("returns a cached record under 6 hours old without fetching", async () => {
    const d = deps();
    d.store.set("us-119-hr-1", { billId: "us-119-hr-1", otherTitles: [], policyArea: null, fetchedAt: NOW.getTime() - HOUR });
    expect(await call(d, "us-119-hr-1")).toMatchObject({ billId: "us-119-hr-1" });
    expect(d.fetchJson).not.toHaveBeenCalled();
  });

  it("refetches a cached record over 6 hours old", async () => {
    const d = deps();
    d.store.set("us-119-hr-1", { billId: "us-119-hr-1", fetchedAt: NOW.getTime() - 7 * HOUR });
    await call(d, "us-119-hr-1");
    expect(d.fetchJson).toHaveBeenCalled();
  });

  it("refuses a fresh lookup over the per-account limit, before any request", async () => {
    const d = deps({ allowFetch: () => false });
    await expect(call(d, "us-119-hr-1")).rejects.toMatchObject({ code: "resource-exhausted" });
    expect(d.fetchJson).not.toHaveBeenCalled();
  });

  it("still serves a cached bill to an account over the limit", async () => {
    const d = deps({ allowFetch: () => false });
    d.store.set("us-119-hr-1", { billId: "us-119-hr-1", otherTitles: [], policyArea: null, fetchedAt: NOW.getTime() - HOUR });
    expect(await call(d, "us-119-hr-1")).toMatchObject({ billId: "us-119-hr-1" });
  });

  it("refetches a cached record saved before titles were stored", async () => {
    const d = deps();
    d.store.set("us-119-hr-1", { billId: "us-119-hr-1", fetchedAt: NOW.getTime() - HOUR });
    expect(await call(d, "us-119-hr-1")).toMatchObject({ shortTitle: "One Big Beautiful Bill Act" });
    expect(d.fetchJson).toHaveBeenCalled();
  });

  it("refetches a cached record saved before policy areas were stored; serves one with policyArea null", async () => {
    const stale = deps();
    stale.store.set("us-119-hr-1", { billId: "us-119-hr-1", otherTitles: [], fetchedAt: NOW.getTime() - HOUR });
    expect(await call(stale, "us-119-hr-1")).toMatchObject({ policyArea: "Economics and Public Finance" });
    expect(stale.fetchJson).toHaveBeenCalled();
    const fresh = deps();
    fresh.store.set("us-119-hr-1", { billId: "us-119-hr-1", otherTitles: [], policyArea: null, fetchedAt: NOW.getTime() - HOUR });
    await call(fresh, "us-119-hr-1");
    expect(fresh.fetchJson).not.toHaveBeenCalled();
  });

  it("maps a Congress.gov 404 to not-found", async () => {
    const d = deps({ fetchJson: vi.fn(async () => ({ status: 404, body: {} })) });
    await expect(call(d, "us-119-hr-99999")).rejects.toMatchObject({ code: "not-found" });
  });

  it.each([429, 500, 503])("maps upstream %i to unavailable", async (status) => {
    const d = deps({ fetchJson: vi.fn(async () => ({ status, body: {} })) });
    await expect(call(d, "us-119-hr-1")).rejects.toMatchObject({ code: "unavailable" });
  });

  it("maps a network failure to unavailable", async () => {
    const d = deps({ fetchJson: vi.fn(async () => Promise.reject(new TypeError("fetch failed"))) });
    await expect(call(d, "us-119-hr-1")).rejects.toMatchObject({ code: "unavailable" });
  });

  it("asks Open States for a Wisconsin bill with the right parameters", async () => {
    const d = deps();
    const r = await call(d, "wi-2025-ab-50");
    expect(r).toMatchObject({ billId: "wi-2025-ab-50", sessionEnded: true });
    const call0 = vi.mocked(d.fetchJson).mock.calls.find((c) => c[0].includes("v3.openstates.org/bills"))!;
    const url = new URL(call0[0]);
    expect(url.searchParams.get("jurisdiction")).toBe("wi");
    expect(url.searchParams.get("session")).toBe("2025");
    expect(url.searchParams.get("identifier")).toBe("AB 50");
    expect(url.searchParams.getAll("include").sort()).toEqual(["abstracts", "actions", "other_titles", "sources", "sponsorships"]);
    expect(call0[1]).toEqual({ headers: { "X-API-KEY": KEYS.openStates } });
  });

  it("maps an empty Open States result to not-found", async () => {
    const d = deps({ fetchJson: vi.fn(async (url: string) => ({ status: 200, body: url.includes("/jurisdictions/") ? { legislative_sessions: [] } : { results: [] } })) });
    await expect(call(d, "wi-2025-ab-9999")).rejects.toMatchObject({ code: "not-found" });
  });

  it("never puts a key in an error message", async () => {
    const d = deps({ fetchJson: vi.fn(async (url: string) => Promise.reject(new Error(`failed ${url}`))) });
    const error = (await call(d, "us-119-hr-1").catch((e: unknown) => e)) as Error;
    expect(String(error.message)).not.toContain(KEYS.congress);
    expect(JSON.stringify(error)).not.toContain(KEYS.congress);
  });
});

describe("Wisconsin session list: fetched once per day, not once per bill", () => {
  it("two Wisconsin lookups ask Open States for the session list once", async () => {
    const d = deps({ cache: { get: async () => null, set: async () => {} }, wiSessions: createTtlCache(24 * 3_600_000, () => NOW.getTime()) });
    await call(d, "wi-2025-ab-50");
    await call(d, "wi-2025-ab-50");
    const sessionCalls = vi.mocked(d.fetchJson).mock.calls.filter((c) => c[0].includes("/jurisdictions/"));
    expect(sessionCalls).toHaveLength(1);
  });
});

describe("createTtlCache", () => {
  it("reuses a value until it is older than the limit, then loads again", async () => {
    let t = 0;
    const cache = createTtlCache<number>(1000, () => t);
    const load = vi.fn(async () => t);
    expect(await cache(load)).toBe(0);
    t = 999;
    expect(await cache(load)).toBe(0);
    t = 1000;
    expect(await cache(load)).toBe(1000);
    expect(load).toHaveBeenCalledTimes(2);
  });

  it("does not keep a failed load", async () => {
    const cache = createTtlCache<number>(1000, () => 0);
    await expect(cache(async () => { throw new Error("429"); })).rejects.toThrow("429");
    expect(await cache(async () => 7)).toBe(7);
  });
});

describe("lookupBillHandler: Wisconsin summary", () => {
  it("uses the Legislative Reference Bureau analysis when Open States has no summary", async () => {
    const d = deps();
    const r = await call(d, "wi-2025-ab-50");
    expect(d.fetchText).toHaveBeenCalledWith("https://docs.legis.wisconsin.gov/2025/related/proposals/ab50");
    expect(r.summaryText?.startsWith("This bill establishes")).toBe(true);
  });

  it("still returns the record when the analysis cannot be fetched", async () => {
    const d = deps({ fetchText: vi.fn(async () => Promise.reject(new TypeError("fetch failed"))) });
    expect(await call(d, "wi-2025-ab-50")).toMatchObject({ billId: "wi-2025-ab-50", summaryText: null });
  });

  it("does not fetch the bill text for federal bills", async () => {
    const d = deps();
    await call(d, "us-119-hr-1");
    expect(d.fetchText).not.toHaveBeenCalled();
  });
});
