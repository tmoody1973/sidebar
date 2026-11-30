import { describe, expect, it, vi } from "vitest";
import { error as logError, warn } from "firebase-functions/logger";
import { wiSessionForDate } from "@sidebar/core";
import { searchRelatedHandler, type RelatedBill, type RelatedDeps } from "../src/searchRelated";
import type { IndexedBill } from "../src/index/types";

vi.mock("firebase-functions/logger", async (orig) => ({ ...(await orig<typeof import("firebase-functions/logger")>()), warn: vi.fn(), error: vi.fn() }));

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
    searchCache: { get: vi.fn(async () => null), set: vi.fn(async () => {}) },
    indexStore: { read: vi.fn(async () => null) },
    fetchJson: vi.fn(async (url: string) => {
      if (url.includes("/sponsored-legislation")) return { status: 200, body: sponsored };
      if (url.includes("api.govinfo.gov/search")) return { status: 200, body: govinfo };
      if (url.includes("v3.openstates.org/bills")) return { status: 200, body: { results: [{ identifier: "SB 969", title: "Relating to: nondisclosure agreements and data centers." }, { identifier: "AR 4", title: "A resolution" }] } };
      return { status: 404, body: {} };
    }),
    ...over,
  };
}
const LIVE = { subjects: [], line: null, source: "live" } as const;
const call = (d: RelatedDeps, data: unknown) => searchRelatedHandler(data, "user-1", d) as Promise<RelatedBill[]>;
const callWith = (d: RelatedDeps, data: unknown) => searchRelatedHandler(data, "user-1", d) as Promise<{ source: "index" | "live"; bills: RelatedBill[] }>;

const HOUR = 3_600_000;
const memberCalls = (d: RelatedDeps) => vi.mocked(d.fetchJson).mock.calls.filter((c) => c[0].includes("/sponsored-legislation"));
const US = { jurisdiction: "us", keywords: ["financial"], memberIds: ["F000454"] };
const CACHED = [{ billId: "us-119-hr-10230", title: "Strengthening Oversight for the Financial Sector Act of 2026", sponsorId: "F000454", matched: [] }];

describe("searchRelatedHandler: member list cache", () => {
  it("uses a member's stored list for up to 24 hours without asking Congress.gov", async () => {
    const d = deps({ memberCache: { get: vi.fn(async () => ({ bills: CACHED, fetchedAt: NOW.getTime() - 23 * HOUR })), set: vi.fn(async () => {}) } });
    const r = await call(d, US);
    expect(r[0]).toMatchObject({ billId: CACHED[0]!.billId, sponsorId: "F000454" });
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
    expect((await call(d, US))[0]).toMatchObject({ billId: CACHED[0]!.billId, sponsorId: "F000454" });
    expect(memberCalls(d)).toHaveLength(1);
  });

  it("still searches when the cache cannot be read or written", async () => {
    const d = deps({ memberCache: { get: vi.fn(async () => { throw new Error("firestore down"); }), set: vi.fn(async () => { throw new Error("firestore down"); }) } });
    expect((await call(d, US))[0]).toMatchObject({ billId: CACHED[0]!.billId, sponsorId: "F000454" });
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
      { billId: "us-119-hr-10230", title: "Strengthening Oversight for the Financial Sector Act of 2026", sponsorId: "F000454", matched: ["artificial intelligence", "financial"], ...LIVE },
      { billId: "us-119-s-5358", title: "Financial Artificial Intelligence Risk Reduction Act; FAIRR Act", sponsorId: null, matched: ["artificial intelligence", "financial"], ...LIVE },
    ]);
  });

  it("searches Open States for Wisconsin and keeps only bills and joint resolutions", async () => {
    const d = deps();
    const r = await call(d, { jurisdiction: "wi", keywords: ["data centers"], memberIds: [] });
    expect(r).toEqual([{ billId: "wi-2025-sb-969", title: "Relating to: nondisclosure agreements and data centers.", sponsorId: null, matched: ["data centers"], ...LIVE }]);
    expect(vi.mocked(d.fetchJson).mock.calls[0]![0]).toContain("session=2025");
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

const osResult = (identifier: string) => ({ identifier, title: `Title of ${identifier}` });
const wiBody: Record<string, unknown[]> = {
  "community solar": [osResult("AB 493"), osResult("SB 559")],
  "data centers": [osResult("AB 722"), osResult("AB 493")],
};
const wiFetch = () => vi.fn(async (url: string) => ({ status: 200, body: { results: wiBody[new URL(url).searchParams.get("q")!] ?? [] } }));
const WI = { jurisdiction: "wi", keywords: ["community solar", "data centers"], memberIds: [] };

describe("searchRelatedHandler: one search per phrase", () => {
  it("searches Open States once per phrase and interleaves the results", async () => {
    const d = deps({ fetchJson: wiFetch() });
    const r = await call(d, WI);
    const urls = vi.mocked(d.fetchJson).mock.calls.map((c) => new URL(c[0]));
    expect(urls.map((u) => u.searchParams.get("q"))).toEqual(["community solar", "data centers"]);
    expect(urls.every((u) => u.searchParams.get("per_page") === "10")).toBe(true);
    expect(r.map((b) => b.billId)).toEqual(["wi-2025-ab-493", "wi-2025-ab-722", "wi-2025-sb-559"]);
    expect(r[0]!.matched).toEqual(["community solar", "data centers"]);
    expect(r[1]!.matched).toEqual(["data centers"]);
    expect(r[2]!.matched).toEqual(["community solar"]);
  });

  it("searches GovInfo once per phrase", async () => {
    const byPhrase: Record<string, unknown[]> = {
      "data centers": [{ packageId: "BILLS-119hr1ih", title: "One" }, { packageId: "BILLS-119hr2ih", title: "Two" }],
      "tax breaks": [{ packageId: "BILLS-119hr2ih", title: "Two" }],
    };
    const d = deps({ fetchJson: vi.fn(async (_u: string, init?: { body?: string }) => {
      const q = JSON.parse(String(init?.body)).query as string;
      return { status: 200, body: { results: byPhrase[/\("(.+)"\)$/.exec(q)![1]!] } };
    }) });
    const r = await call(d, { jurisdiction: "us", keywords: ["data centers", "tax breaks"], memberIds: [] });
    const bodies = vi.mocked(d.fetchJson).mock.calls.map((c) => JSON.parse(String(c[1]?.body)));
    expect(bodies.map((b) => b.query)).toEqual([
      'collection:BILLS AND congress:119 AND ("data centers")',
      'collection:BILLS AND congress:119 AND ("tax breaks")',
    ]);
    expect(bodies.every((b) => b.pageSize === 10)).toBe(true);
    expect(bodies.some((b) => /" (AND|OR) "/.test(b.query))).toBe(false);
    expect(r.find((b) => b.billId === "us-119-hr-2")!.matched).toEqual(["data centers", "tax breaks"]);
    expect(r.find((b) => b.billId === "us-119-hr-1")!.matched).toEqual(["data centers"]);
  });

  it("a member's bills come first with no matched phrases", async () => {
    const d = deps();
    const r = await call(d, { jurisdiction: "us", keywords: ["financial"], memberIds: ["F000454"] });
    expect(r[0]).toEqual({ billId: "us-119-hr-10230", title: CACHED[0]!.title, sponsorId: "F000454", matched: ["financial"], ...LIVE });
    expect(r.filter((b) => b.billId === "us-119-hr-10230")).toHaveLength(1);
    const only = await call(deps({ fetchJson: vi.fn(async (u: string) => (u.includes("/sponsored-legislation") ? { status: 200, body: sponsored } : { status: 200, body: { results: [] } })) }), US);
    expect(only).toEqual(CACHED.map((b) => ({ ...b, ...LIVE })));
  });

  it("one phrase failing makes the search not complete (the phrases that answered are kept for the retry); every search failing is unavailable", async () => {
    const some = deps({ fetchJson: vi.fn(async (url: string) => {
      if (new URL(url).searchParams.get("q") === "community solar") throw new Error("boom");
      return { status: 200, body: { results: wiBody["data centers"] } };
    }) });
    await expect(call(some, WI)).rejects.toMatchObject({ code: "unavailable" });
    expect(some.searchCache.set).toHaveBeenCalledWith("wi-2025-data centers", expect.objectContaining({ bills: expect.any(Array) }));
    const none = deps({ fetchJson: vi.fn(async () => { throw new Error("down"); }) });
    await expect(call(none, WI)).rejects.toMatchObject({ code: "unavailable" });
  });

  it("returns at most 20 bills", async () => {
    const many = Array.from({ length: 10 }, (_, i) => osResult(`AB ${i + 1}`));
    const more = Array.from({ length: 10 }, (_, i) => osResult(`SB ${i + 1}`));
    const third = Array.from({ length: 10 }, (_, i) => osResult(`AB ${i + 100}`));
    const bodies = [many, more, third];
    let n = 0;
    const d = deps({ fetchJson: vi.fn(async () => ({ status: 200, body: { results: bodies[n++] } })) });
    const r = await call(d, { jurisdiction: "wi", keywords: ["one", "two", "three"], memberIds: [] });
    expect(r).toHaveLength(20);
    expect(r.slice(0, 3).map((b) => b.billId)).toEqual(["wi-2025-ab-1", "wi-2025-sb-1", "wi-2025-ab-100"]);
  });
});

describe("searchRelatedHandler: Wisconsin phrases run one at a time", () => {
  const flush = () => new Promise((r) => setTimeout(r, 0));

  it("starts the second Open States request only after the first has settled", async () => {
    let release!: () => void;
    const gate = new Promise<void>((r) => (release = r));
    const fetchJson = vi.fn(async (url: string) => {
      if (fetchJson.mock.calls.length === 1) await gate;
      return { status: 200, body: { results: wiBody[new URL(url).searchParams.get("q")!] } };
    });
    const pending = call(deps({ fetchJson }), WI);
    await flush();
    expect(fetchJson).toHaveBeenCalledTimes(1);
    release();
    const r = await pending;
    expect(fetchJson).toHaveBeenCalledTimes(2);
    expect(r).toHaveLength(3);
  });

  it("still tries the next phrase when the first one fails", async () => {
    const fetchJson = vi.fn(async (url: string) => {
      if (new URL(url).searchParams.get("q") === "community solar") throw new Error("429");
      return { status: 200, body: { results: wiBody[new URL(url).searchParams.get("q")!] } };
    });
    await expect(call(deps({ fetchJson }), WI)).rejects.toMatchObject({ code: "unavailable" }); // not complete: see the next describe
    expect(fetchJson.mock.calls.some((c) => c[0].includes("data+centers") || c[0].includes("data%20centers"))).toBe(true);
  });
});

describe("searchRelatedHandler: Wisconsin time budget", () => {
  const WI3 = { jurisdiction: "wi", keywords: ["community solar", "data centers", "tax breaks"], memberIds: [] };
  const clockDeps = (start: Date, fetchJson: RelatedDeps["fetchJson"]) => {
    let t = start.getTime();
    return { advance: (ms: number) => (t += ms), d: deps({ now: () => new Date(t), fetchJson }) };
  };
  const body = (url: string) => ({ status: 200, body: { results: wiBody[new URL(url).searchParams.get("q")!] ?? [] } });

  it("stops starting Wisconsin phrases once 20 seconds have passed; the search is not complete, and what was found is kept for the retry", async () => {
    let advance!: (ms: number) => number;
    const fetchJson = vi.fn(async (url: string) => { advance(21_000); return body(url); });
    const c = clockDeps(NOW, fetchJson);
    advance = c.advance;
    await expect(call(c.d, WI3)).rejects.toMatchObject({ code: "unavailable" });
    expect(fetchJson).toHaveBeenCalledTimes(1);
    expect(c.d.searchCache.set).toHaveBeenCalledTimes(1);
  });

  it("the first phrase always runs", async () => {
    const fetchJson = vi.fn(async (url: string) => body(url));
    const c = clockDeps(new Date(NOW.getTime() + 999 * HOUR), fetchJson);
    await call(c.d, { ...WI3, keywords: ["community solar"] });
    expect(fetchJson).toHaveBeenCalledTimes(1);
  });

  it("under the budget every phrase still runs", async () => {
    let advance!: (ms: number) => number;
    const fetchJson = vi.fn(async (url: string) => { advance(5_000); return body(url); });
    const c = clockDeps(NOW, fetchJson);
    advance = c.advance;
    await call(c.d, WI3);
    expect(fetchJson).toHaveBeenCalledTimes(3);
  });

  it('when the only phrase that ran was refused, the search is "unavailable"', async () => {
    let advance!: (ms: number) => number;
    const fetchJson = vi.fn(async (_url: string) => { advance(21_000); throw new Error("429"); });
    const c = clockDeps(NOW, fetchJson);
    advance = c.advance;
    await expect(call(c.d, WI3)).rejects.toMatchObject({ code: "unavailable" });
    expect(fetchJson.mock.calls.length).toBeLessThanOrEqual(2); // the first phrase's own retry, never a later phrase
    expect(fetchJson.mock.calls.every((cl) => new URL(cl[0]).searchParams.get("q") === "community solar")).toBe(true);
  });
});

describe("searchRelatedHandler: repeated keywords", () => {
  it.each(["wi", "us"])("searches a repeated keyword once (%s) and lists it once in matched", async (jurisdiction) => {
    const d = deps();
    const r = await call(d, { jurisdiction, keywords: ["Data Centers", "data centers", "DATA CENTERS"], memberIds: [] });
    expect(vi.mocked(d.fetchJson)).toHaveBeenCalledTimes(1);
    expect(r.every((b) => b.matched.length === 1 && b.matched[0] === "Data Centers")).toBe(true);
    expect(r.length).toBeGreaterThan(0);
  });
});

describe("searchRelatedHandler: phrase cache", () => {
  const entry = { bills: [{ billId: "wi-2025-ab-1", title: "Cached", sponsorId: null, matched: ["community solar"] }], fetchedAt: NOW.getTime() - 23 * HOUR };
  const WI1 = { jurisdiction: "wi", keywords: ["Community Solar"], memberIds: [] };

  it("uses a stored phrase result for 24 hours", async () => {
    const d = deps({ searchCache: { get: vi.fn(async () => entry), set: vi.fn(async () => {}) } });
    const r = await call(d, WI1);
    expect(d.searchCache.get).toHaveBeenCalledWith("wi-2025-community solar");
    expect(d.fetchJson).not.toHaveBeenCalled();
    expect(r).toEqual([{ ...entry.bills[0], matched: ["Community Solar"], ...LIVE }]);
  });

  it("stores a fresh result with the fetch time, and refetches an old one", async () => {
    const d = deps({ fetchJson: wiFetch(), searchCache: { get: vi.fn(async () => ({ ...entry, fetchedAt: NOW.getTime() - 25 * HOUR })), set: vi.fn(async () => {}) } });
    await call(d, { jurisdiction: "wi", keywords: ["data centers"], memberIds: [] });
    expect(d.fetchJson).toHaveBeenCalledTimes(1);
    expect(d.searchCache.set).toHaveBeenCalledWith("wi-2025-data centers", {
      bills: [{ billId: "wi-2025-ab-722", title: "Title of AB 722", sponsorId: null, matched: ["data centers"] }, { billId: "wi-2025-ab-493", title: "Title of AB 493", sponsorId: null, matched: ["data centers"] }],
      fetchedAt: NOW.getTime(),
    });
  });

  it("keys U.S. searches by Congress", async () => {
    const d = deps();
    await call(d, { jurisdiction: "us", keywords: ["Tax Breaks"], memberIds: [] });
    expect(d.searchCache.get).toHaveBeenCalledWith("us-119-tax breaks");
  });

  it("a failed cache write logs the place and the failure, never the key, phrase or member ID", async () => {
    vi.mocked(warn).mockClear();
    const set = vi.fn(async () => { throw new Error("write to wi-2025-community solar refused"); });
    const d = deps({ searchCache: { get: vi.fn(async () => null), set }, memberCache: { get: vi.fn(async () => null), set } });
    await call(d, { jurisdiction: "wi", keywords: ["community solar"], memberIds: [] });
    await call(d, { jurisdiction: "us", keywords: ["tax breaks"], memberIds: ["F000454"] });
    expect(warn).toHaveBeenCalled();
    const text = JSON.stringify(vi.mocked(warn).mock.calls);
    expect(text).not.toMatch(/community|solar|tax breaks|F000454|wi-2025|us-119|user-1/);
    expect(text).toMatch(/phrase/);
    expect(text).toMatch(/member/);
  });

  it("still searches when the phrase cache cannot be read or written", async () => {
    const d = deps({ fetchJson: wiFetch(), searchCache: { get: vi.fn(async () => { throw new Error("down"); }), set: vi.fn(async () => { throw new Error("down"); }) } });
    expect(await call(d, WI)).toHaveLength(3);
  });
});

describe("searchRelatedHandler: lists stored by the previous function", () => {
  // The function now in production stored member bills without `matched`; reading them must not throw.
  const OLD_SHAPE = [
    { billId: "us-119-hr-9902", title: "Federal Naming Standards Act", sponsorId: "F000454" },
    { billId: "us-119-hr-10230", title: "Strengthening Oversight for the Financial Sector Act of 2026", sponsorId: "F000454" },
  ] as unknown as typeof CACHED;

  it("a stored member list without `matched` still searches; the member's bill keeps its sponsor", async () => {
    const d = deps({ memberCache: { get: vi.fn(async () => ({ bills: OLD_SHAPE, fetchedAt: NOW.getTime() - HOUR })), set: vi.fn(async () => {}) } });
    const r = await call(d, US);
    expect(r.find((b) => b.billId === "us-119-hr-9902")).toEqual({ ...OLD_SHAPE[0], matched: [], ...LIVE });
    expect(r.find((b) => b.billId === "us-119-hr-10230")).toMatchObject({ sponsorId: "F000454", matched: ["financial"] });
  });

  it("a damaged stored list is ignored and fetched again, not left to block the source for a day", async () => {
    for (const bills of [null, "oops", { 0: OLD_SHAPE[0] }]) {
      const set = vi.fn(async () => {});
      const d = deps({ memberCache: { get: vi.fn(async () => ({ bills, fetchedAt: NOW.getTime() - HOUR }) as never), set } });
      const r = await call(d, US);
      expect(r.some((b) => b.sponsorId === "F000454")).toBe(true); // fetched from Congress.gov instead
      expect(set).toHaveBeenCalled();
    }
  });

  it("a stored entry that is not a bill is dropped", async () => {
    const d = deps({ memberCache: { get: vi.fn(async () => ({ bills: [null, { title: "no id" }, OLD_SHAPE[0]], fetchedAt: NOW.getTime() - HOUR }) as never), set: vi.fn(async () => {}) } });
    const r = await call(d, US);
    expect(r.every((b) => typeof b.billId === "string" && typeof b.title === "string")).toBe(true);
    expect(r.some((b) => b.billId === "us-119-hr-9902")).toBe(true);
  });

  it("a stored phrase result without `matched` is stamped with today's phrase", async () => {
    const entry = { bills: [{ billId: "wi-2025-ab-1", title: "Cached", sponsorId: null }] as unknown as typeof CACHED, fetchedAt: NOW.getTime() - HOUR };
    const d = deps({ searchCache: { get: vi.fn(async () => entry), set: vi.fn(async () => {}) } });
    expect(await call(d, { jurisdiction: "wi", keywords: ["Community Solar"], memberIds: [] })).toEqual([{ billId: "wi-2025-ab-1", title: "Cached", sponsorId: null, matched: ["Community Solar"], ...LIVE }]);
  });
});

describe("searchRelatedHandler: an incomplete search that found nothing is not an answer", () => {
  const clockDeps = (fetchJson: RelatedDeps["fetchJson"]) => {
    let t = NOW.getTime();
    return { advance: (ms: number) => (t += ms), d: deps({ now: () => new Date(t), fetchJson }) };
  };
  const q = (url: string) => new URL(url).searchParams.get("q");

  it("wi: the first phrase finds nothing and the second is refused: unavailable", async () => {
    const d = deps({ fetchJson: vi.fn(async (url: string) => { if (q(url) === "data centers") throw new Error("429"); return { status: 200, body: { results: [] } }; }) });
    await expect(call(d, WI)).rejects.toMatchObject({ code: "unavailable", message: "The official records could not be reached." });
  });

  it("wi: the budget stops the search after a first phrase that found nothing: unavailable", async () => {
    let advance!: (ms: number) => number;
    const fetchJson = vi.fn(async () => { advance(21_000); return { status: 200, body: { results: [] } }; });
    const c = clockDeps(fetchJson);
    advance = c.advance;
    await expect(call(c.d, WI)).rejects.toMatchObject({ code: "unavailable" });
    expect(fetchJson).toHaveBeenCalledTimes(1);
  });

  it("wi: the first phrase finds a bill and the second is refused: still not complete, so the panel can never say 'no bill matches' on it", async () => {
    const d = deps({ fetchJson: vi.fn(async (url: string) => { if (q(url) === "data centers") throw new Error("429"); return { status: 200, body: { results: wiBody[q(url)!] } }; }) });
    await expect(call(d, WI)).rejects.toMatchObject({ code: "unavailable", message: "The official records could not be reached." });
  });

  it("wi: the retry is cheap and complete: the phrase that answered comes from the store, only the refused one is asked again", async () => {
    const store = new Map<string, { bills: typeof CACHED; fetchedAt: number }>();
    const searchCache = { get: vi.fn(async (k: string) => store.get(k) ?? null), set: vi.fn(async (k: string, v: { bills: typeof CACHED; fetchedAt: number }) => void store.set(k, v)) };
    let refuse = true;
    const fetchJson = vi.fn(async (url: string) => { if (q(url) === "data centers" && refuse) throw new Error("429"); return { status: 200, body: { results: wiBody[q(url)!] } }; });
    const d = deps({ fetchJson, searchCache });
    await expect(call(d, WI)).rejects.toMatchObject({ code: "unavailable" });
    refuse = false;
    fetchJson.mockClear();
    const r = await call(d, WI);
    expect(fetchJson.mock.calls.map((c) => q(c[0]))).toEqual(["data centers"]);
    expect(r.map((b) => b.billId)).toEqual(["wi-2025-ab-493", "wi-2025-ab-722", "wi-2025-sb-559"]);
  });

  it("us: one GovInfo phrase fails and another finds bills: not complete", async () => {
    const d = deps({ fetchJson: vi.fn(async (url: string, init?: { body?: string }) => {
      if (url.includes("/sponsored-legislation")) return { status: 200, body: sponsored };
      if (String(init?.body).includes("tax breaks")) throw new Error("down");
      return { status: 200, body: govinfo };
    }) });
    await expect(call(d, { jurisdiction: "us", keywords: ["financial", "tax breaks"], memberIds: ["F000454"] })).rejects.toMatchObject({ code: "unavailable" });
  });

  it("us: a member list failing does not make the search incomplete (it is a bonus source)", async () => {
    const d = deps({ fetchJson: vi.fn(async (url: string) => { if (url.includes("/sponsored-legislation")) throw new Error("down"); return { status: 200, body: govinfo }; }) });
    expect((await call(d, US)).length).toBeGreaterThan(0);
  });

  it("us: every GovInfo phrase fails while the member list answers: unavailable", async () => {
    const d = deps({ fetchJson: vi.fn(async (url: string) => { if (url.includes("/sponsored-legislation")) return { status: 200, body: sponsored }; throw new Error("down"); }) });
    await expect(call(d, { jurisdiction: "us", keywords: ["financial", "tax breaks"], memberIds: ["F000454"] })).rejects.toMatchObject({ code: "unavailable" });
  });

  it("us: every phrase answers with no bills: a normal answer (the member's bills, or none)", async () => {
    const empty = (u: string) => (u.includes("/sponsored-legislation") ? { status: 200, body: sponsored } : { status: 200, body: { results: [] } });
    expect(await call(deps({ fetchJson: vi.fn(async (u: string) => empty(u)) }), US)).toEqual(CACHED.map((b) => ({ ...b, ...LIVE })));
    expect(await call(deps({ fetchJson: vi.fn(async (u: string) => empty(u)) }), { ...US, memberIds: [] })).toEqual([]);
  });
});

describe("searchRelatedHandler: member lists and phrases share the twenty places", () => {
  it("interleaves every member list and every phrase in one round-robin, members first in each round", async () => {
    const ids = ["A000001", "B000002", "C000003"];
    const memberList = (id: string) => ({ sponsoredLegislation: Array.from({ length: 10 }, (_, i) => ({ congress: 119, type: "HR", number: `${ids.indexOf(id) + 1}0${i}`, title: `${id} bill ${i}`, latestAction: { actionDate: `2026-09-${String(30 - i).padStart(2, "0")}` } })) });
    const phraseList = (p: string) => ({ results: Array.from({ length: 10 }, (_, i) => ({ packageId: `BILLS-119s${p === "data centers" ? 1 : 2}0${i}is`, title: `${p} bill ${i}` })) });
    const d = deps({ fetchJson: vi.fn(async (url: string, init?: { body?: string }) => {
      const id = ids.find((x) => url.includes(`/member/${x}/`));
      if (id) return { status: 200, body: memberList(id) };
      return { status: 200, body: phraseList(/\("(.+)"\)$/.exec(JSON.parse(String(init?.body)).query)![1]!) };
    }) });
    const r = await call(d, { jurisdiction: "us", keywords: ["data centers", "tax breaks"], memberIds: ids });
    expect(r).toHaveLength(20);
    expect(r.slice(0, 5).map((b) => b.title)).toEqual(["A000001 bill 0", "B000002 bill 0", "C000003 bill 0", "data centers bill 0", "tax breaks bill 0"]);
    for (const source of [...ids, "data centers", "tax breaks"]) expect(r.some((b) => b.title.startsWith(source))).toBe(true);
  });
});

// ---- the nightly index ----
const ibill = (billId: string, title: string, o: Partial<IndexedBill> = {}): IndexedBill => ({ billId, title, lines: [], subjects: [], sponsorId: null, updated: "2026-09-01", ...o });
const BILLS = [ibill("us-119-s-1", "Drone rules", { sponsorId: "F000454", subjects: ["Transportation and Public Works", "Drone rules"] }), ibill("us-119-s-2", "Fishing")];
const WI_BILLS = [ibill("wi-2025-ab-7", "Drone rules")];
const indexDeps = (over: Partial<RelatedDeps> = {}, builtAt = NOW.getTime() - HOUR) =>
  deps({ allowFetch: vi.fn(() => false), indexStore: { read: vi.fn(async (id: string) => ({ builtAt, bills: id.startsWith("us") ? BILLS : WI_BILLS })) }, ...over });
const DRONE = { jurisdiction: "us", keywords: ["drone"], memberIds: ["F000454"] };

describe("searchRelatedHandler: the index", () => {
  it("uses the index when it is under 72 hours old and makes no upstream request", async () => {
    const d = indexDeps({}, NOW.getTime() - 71 * HOUR);
    const r = await call(d, DRONE);
    expect(r).toEqual([{ billId: "us-119-s-1", title: "Drone rules", sponsorId: "F000454", matched: ["drone"], subjects: [], line: null, source: "index" }]); // one-word phrase: no heading (item 1)
    expect(d.indexStore.read).toHaveBeenCalledWith("us-119");
    expect(d.fetchJson).not.toHaveBeenCalled();
    expect(d.searchCache.get).not.toHaveBeenCalled();
    expect(d.searchCache.set).not.toHaveBeenCalled();
    expect(d.memberCache.get).not.toHaveBeenCalled();
    expect(d.allowFetch).not.toHaveBeenCalled(); // the fresh-lookup limit is not counted
  });

  it.each([
    ["missing", async () => null],
    ["older than 72 hours", async () => ({ builtAt: NOW.getTime() - 73 * HOUR, bills: BILLS })],
    ["unreadable", async () => { throw new Error("firestore down"); }],
  ])("falls back to the live search when the index is %s", async (_name, read) => {
    const d = deps({ indexStore: { read: vi.fn(read) } });
    const r = await call(d, US);
    expect(r[0]).toMatchObject({ billId: CACHED[0]!.billId, sponsorId: "F000454", subjects: [], line: null, source: "live" });
    expect(d.fetchJson).toHaveBeenCalled();
  });

  describe("a throw inside the index search", () => {
    // One malformed stored record (no `subjects` list) makes the tokeniser throw for every request until the next build.
    const broken = () => deps({ indexStore: { read: vi.fn(async () => ({ builtAt: NOW.getTime() - HOUR, bills: [...BILLS, { billId: "us-119-s-3", title: "Broken" } as IndexedBill] })) } });
    it("answers from the live path, logs one error naming the index and the failure only", async () => {
      vi.mocked(logError).mockClear();
      const d = broken();
      const r = await callWith(d, { ...DRONE, withSource: true });
      expect(r.source).toBe("live");
      expect(r.bills[0]).toMatchObject({ source: "live" });
      expect(d.fetchJson).toHaveBeenCalled();
      expect(d.searchCache.get).toHaveBeenCalled();
      expect(logError).toHaveBeenCalledTimes(1);
      const text = JSON.stringify(vi.mocked(logError).mock.calls[0]);
      expect(text).toContain("us-119");
      expect(text).toMatch(/subjects|undefined/);
      expect(text).not.toMatch(/drone|F000454|user-1/);
    });
    it("the live path's limit still applies", async () => {
      await expect(call({ ...broken(), allowFetch: () => false }, DRONE)).rejects.toMatchObject({ code: "resource-exhausted" });
    });
  });

  it("still applies the account limit on the live path", async () => {
    await expect(call(deps({ allowFetch: () => false }), US)).rejects.toMatchObject({ code: "resource-exhausted" });
  });

  it("answers Wisconsin from wi-{session}; no sponsor bonus applies there", async () => {
    const d = indexDeps();
    const r = await call(d, { jurisdiction: "wi", keywords: ["drone"], memberIds: ["F000454"] });
    expect(d.indexStore.read).toHaveBeenCalledWith(`wi-${wiSessionForDate(NOW)}`);
    expect(r).toMatchObject([{ billId: "wi-2025-ab-7", sponsorId: null, source: "index" }]);
  });

  it("sets sponsorId only for the request's members", async () => {
    const r = await call(indexDeps(), { jurisdiction: "us", keywords: ["drone"], memberIds: [] });
    expect(r[0]!.sponsorId).toBeNull();
  });

  it("an old panel's request (no policyAreas) still works; requested areas are accepted for both places", async () => {
    expect(await call(indexDeps(), DRONE)).toHaveLength(1);
    expect(await call(indexDeps(), { ...DRONE, policyAreas: ["Energy", "Taxation"] })).toHaveLength(1);
    expect(await call(indexDeps(), { jurisdiction: "wi", keywords: ["drone"], memberIds: [], policyAreas: ["Energy"] })).toHaveLength(1);
  });

  it.each([
    ["an unknown area", ["Fishing"]],
    ["Private Legislation", ["Private Legislation"]],
    ["more than two", ["Energy", "Taxation", "Health"]],
    ["not an array", "Energy"],
    ["a non-string", [4]],
  ])("refuses %s as a policy area", async (_n, policyAreas) => {
    await expect(call(indexDeps(), { ...DRONE, policyAreas })).rejects.toMatchObject({ code: "invalid-argument" });
  });

  it("keeps one copy: no re-read within an hour, a re-read after it, and a newer builtAt replaces the copy", async () => {
    let t = NOW.getTime();
    let version = { builtAt: NOW.getTime() - HOUR, bills: BILLS };
    const read = vi.fn(async () => version);
    const d = deps({ now: () => new Date(t), indexStore: { read } });
    await call(d, DRONE);
    t += 59 * 60_000;
    await call(d, DRONE);
    expect(read).toHaveBeenCalledTimes(1);
    version = { builtAt: t, bills: [ibill("us-119-s-9", "Drone swarms")] };
    t += 2 * 60_000;
    const r = await call(d, DRONE);
    expect(read).toHaveBeenCalledTimes(2);
    expect(ids(r)).toEqual(["us-119-s-9"]);
  });

  it("asks again for a missing index after 5 minutes, not on every request", async () => {
    let t = NOW.getTime();
    const read = vi.fn(async () => null);
    const d = deps({ now: () => new Date(t), indexStore: { read } });
    await call(d, US);
    t += 4 * 60_000;
    await call(d, US);
    expect(read).toHaveBeenCalledTimes(1);
    t += 2 * 60_000;
    await call(d, US);
    expect(read).toHaveBeenCalledTimes(2);
  });
});
const ids = (r: { billId: string }[]) => r.map((b) => b.billId);

describe("searchRelatedHandler: withSource", () => {
  it("without the flag, both paths return the bare array", async () => {
    expect(Array.isArray(await call(indexDeps(), DRONE))).toBe(true);
    expect(Array.isArray(await call(deps(), US))).toBe(true);
    expect(Array.isArray(await call(indexDeps(), { ...DRONE, keywords: ["zebra"], memberIds: [] }))).toBe(true); // empty index answer
  });

  it("with the flag, the index path returns { source: index, bills }", async () => {
    const r = await callWith(indexDeps(), { ...DRONE, withSource: true });
    expect(r.source).toBe("index");
    expect(r.bills).toHaveLength(1);
  });

  it("with the flag, the live path returns { source: live, bills }", async () => {
    const r = await callWith(deps(), { ...US, withSource: true });
    expect(r.source).toBe("live");
    expect(r.bills[0]).toMatchObject({ billId: CACHED[0]!.billId, source: "live" });
  });

  it("an empty index answer with the flag says index, and uses no upstream, cache or limiter", async () => {
    const d = indexDeps();
    expect(await callWith(d, { jurisdiction: "us", keywords: ["zebra"], memberIds: [], withSource: true })).toEqual({ source: "index", bills: [] });
    expect(d.fetchJson).not.toHaveBeenCalled();
    expect(d.searchCache.get).not.toHaveBeenCalled();
    expect(d.memberCache.get).not.toHaveBeenCalled();
    expect(d.allowFetch).not.toHaveBeenCalled();
  });

  it("an empty live answer with the flag says live", async () => {
    const empty = (u: string) => (u.includes("/sponsored-legislation") ? { status: 200, body: { sponsoredLegislation: [] } } : { status: 200, body: { results: [] } });
    const d = deps({ fetchJson: vi.fn(async (u: string) => empty(u)) });
    expect(await callWith(d, { ...US, memberIds: [], withSource: true })).toEqual({ source: "live", bills: [] });
  });

  it.each([["true"], [1], [null], [{}]])("refuses a non-boolean flag (%j)", async (withSource) => {
    await expect(call(indexDeps(), { ...DRONE, withSource })).rejects.toMatchObject({ code: "invalid-argument" });
  });

  it("accepts an explicit false as the bare array", async () => {
    expect(Array.isArray(await call(indexDeps(), { ...DRONE, withSource: false }))).toBe(true);
  });
});

describe("searchRelatedHandler: a failed re-read", () => {
  const HOURS = 3_600_000;
  const run = async (ageHours: number, reread: () => Promise<never>) => {
    let t = NOW.getTime();
    const read = vi.fn().mockResolvedValueOnce({ builtAt: t - ageHours * HOURS, bills: BILLS }).mockImplementation(reread);
    const d = deps({ now: () => new Date(t), allowFetch: vi.fn(() => true), indexStore: { read } });
    await call(d, DRONE);
    t += 61 * 60_000;
    vi.mocked(warn).mockClear();
    return { d, r: await call(d, DRONE) };
  };
  const down = async () => { throw new Error("firestore down"); };

  it("keeps answering from a 10-hour-old copy, with no upstream request, and logs one warning without request data", async () => {
    const { d, r } = await run(10, down);
    expect(r[0]).toMatchObject({ billId: "us-119-s-1", source: "index" });
    expect(d.fetchJson).not.toHaveBeenCalled();
    expect(warn).toHaveBeenCalledTimes(1);
    const text = JSON.stringify(vi.mocked(warn).mock.calls[0]);
    expect(text).toContain("us-119");
    expect(text).toContain("firestore down");
    expect(text).not.toMatch(/drone|F000454|user-1/);
  });

  it("goes live when the copy is 73 hours old", async () => {
    const { d, r } = await run(71.5, down);
    expect(r[0]).toMatchObject({ source: "live" });
    expect(d.fetchJson).toHaveBeenCalled();
  });
});
