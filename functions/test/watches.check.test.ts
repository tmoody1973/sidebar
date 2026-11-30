import { describe, expect, it, vi } from "vitest";
import { runWatchChecks } from "../src/watches/check";
import type { NewMatch, StoredWatch, WatchListing, WatchStore } from "../src/watches/types";
import type { IndexedBill } from "../src/index/types";

const NOW = new Date("2026-12-01T11:30:00Z");
const bill = (billId: string, title: string): IndexedBill => ({ billId, title, lines: [], subjects: ["Education"], sponsorId: null, updated: "2026-11-01" });
const US_INDEX = [
  ...Array.from({ length: 14 }, (_, i) => bill(`us-119-hr-${i + 1}`, `School funding formula ${i + 1}`)),
  ...Array.from({ length: 30 }, (_, i) => bill(`us-119-s-${i + 1}`, `Filler ${i}`)),
];
const WI_INDEX = [bill("wi-2025-ab-50", "School funding in Wisconsin"), ...Array.from({ length: 30 }, (_, i) => bill(`wi-2025-sb-${i + 1}`, `Filler ${i}`))];

const watch = (over: Partial<StoredWatch> = {}): StoredWatch => ({
  keywords: ["school funding"], where: "us", from: "typed", paused: false, createdAt: new Date("2026-11-01"), lastRunAt: new Date("2026-11-30"), skipped: [], ...over,
});
const listing = (path: string, w: StoredWatch, matchIds: string[] = [], undismissed = matchIds.length): WatchListing => ({
  path, watch: w, matches: async () => ({ matchIds: new Set(matchIds), undismissed }),
});
/** A watch whose listed matches cannot be read. */
const unreadable = (path: string, w: StoredWatch): WatchListing => ({ path, watch: w, matches: async () => Promise.reject(new Error("unavailable")) });

function setup(listings: WatchListing[], finish: WatchStore["finishRun"] = async () => true) {
  const finishRun = vi.fn(finish);
  const store: WatchStore = {
    count: vi.fn(), findSame: vi.fn(), create: vi.fn(),
    listAll: () => (async function* () { for (const l of listings) yield l; })(),
    finishRun,
  };
  const index = vi.fn(async (id: string): Promise<readonly IndexedBill[] | null> => (id === "us-119" ? US_INDEX : id === "wi-2025" ? WI_INDEX : null));
  return { store, index, finishRun };
}
const go = (s: ReturnType<typeof setup>) => runWatchChecks({ store: s.store, index: s.index, now: () => NOW });
const added = (s: ReturnType<typeof setup>, n = 0): NewMatch[] => s.finishRun.mock.calls[n]![2];

describe("runWatchChecks", () => {
  it("leaves a paused watch untouched", async () => {
    const s = setup([listing("users/u1/topicWatches/a", watch({ paused: true }))]);
    expect(await go(s)).toEqual({ checked: 0, added: 0, skipped: 0, failed: 0 });
    expect(s.finishRun).not.toHaveBeenCalled();
  });

  it("adds at most 10 undismissed matches and stamps the run", async () => {
    const s = setup([listing("users/u1/topicWatches/a", watch())]);
    const out = await go(s);
    expect(added(s)).toHaveLength(10);
    expect(added(s)[0]!.foundAt).toEqual(NOW);
    expect(s.finishRun.mock.calls[0]![1]).toEqual({ at: NOW, skipped: [] });
    expect(out).toEqual({ checked: 1, added: 10, skipped: 0, failed: 0 });
  });

  it("never re-adds a listed bill, dismissed or not, and counts only undismissed against the cap", async () => {
    const s = setup([listing("users/u1/topicWatches/a", watch(), ["us-119-hr-1", "us-119-hr-2", "us-119-hr-3"], 1)]);
    await go(s);
    const ids = added(s).map((m) => m.billId);
    expect(ids).not.toContain("us-119-hr-1");
    expect(ids).not.toContain("us-119-hr-2");
    expect(ids).toHaveLength(9); // room for 9 (10 allowed, 1 of the 3 listed is still shown); the 3 listed are skipped
  });

  it("still finds a new match when the first 10 matches are all listed already", async () => {
    // 14 federal bills match. hr-1..hr-10 were listed before (5 of them dismissed since), so room for 5 more remains: hr-11..hr-14.
    const listed = Array.from({ length: 10 }, (_, i) => `us-119-hr-${i + 1}`);
    const s = setup([listing("users/u1/topicWatches/a", watch(), listed, 5)]);
    await go(s);
    expect(added(s).map((m) => m.billId)).toEqual(["us-119-hr-11", "us-119-hr-12", "us-119-hr-13", "us-119-hr-14"]);
  });

  it("finds a 21st match once the 20 best-ranked are all listed already", async () => {
    // 25 equally ranked matches in a stable order (zero-padded IDs); the first 20 were listed before, 15 of them dismissed since.
    const bills = Array.from({ length: 25 }, (_, i) => bill(`us-119-hr-${String(i + 1).padStart(3, "0")}`, `School funding formula ${i + 1}`));
    const listed = bills.slice(0, 20).map((b) => b.billId);
    const s = setup([listing("users/u1/topicWatches/a", watch(), listed, 5)]);
    s.index.mockImplementation(async (id) => (id === "us-119" ? [...bills, ...US_INDEX.slice(14)] : null));
    await go(s);
    expect(added(s).map((m) => m.billId)).toEqual(["us-119-hr-021", "us-119-hr-022", "us-119-hr-023", "us-119-hr-024", "us-119-hr-025"]);
  });

  it("adds nothing once 10 are shown", async () => {
    const s = setup([listing("users/u1/topicWatches/a", watch(), ["x"], 10)]);
    await go(s);
    expect(added(s)).toEqual([]);
  });

  it("checks Congress only while the Wisconsin index is out of date, and records it", async () => {
    const s = setup([listing("users/u1/topicWatches/a", watch({ where: "both" }))]);
    s.index.mockImplementation(async (id) => (id === "us-119" ? US_INDEX : null));
    const out = await go(s);
    expect(s.finishRun.mock.calls[0]![1].skipped).toEqual(["wi"]);
    expect(added(s).every((m) => m.billId.startsWith("us-"))).toBe(true);
    expect(out.skipped).toBe(1);
  });

  it("finds Wisconsin bills when its index is fresh", async () => {
    const s = setup([listing("users/u1/topicWatches/a", watch({ where: "wi" }))]);
    await go(s);
    expect(added(s).map((m) => m.billId)).toEqual(["wi-2025-ab-50"]);
  });

  it("reads each index once per run", async () => {
    const s = setup([listing("users/u1/topicWatches/a", watch({ where: "both" })), listing("users/u2/topicWatches/b", watch({ where: "both" }))]);
    await go(s);
    expect(s.index).toHaveBeenCalledTimes(2);
  });

  it("writes no matches for a watch deleted during the run, and still counts it checked", async () => {
    const s = setup([listing("users/u1/topicWatches/a", watch())], async () => false);
    expect(await go(s)).toEqual({ checked: 1, added: 0, skipped: 0, failed: 0 });
  });

  it("counts a watch whose listed matches cannot be read and checks the ones after it", async () => {
    const s = setup([listing("users/u1/topicWatches/a", watch()), unreadable("users/u2/topicWatches/b", watch()), listing("users/u3/topicWatches/c", watch())]);
    const out = await go(s);
    expect(out).toEqual({ checked: 2, added: 20, skipped: 0, failed: 1 });
    expect(s.finishRun.mock.calls.map((c) => c[0])).toEqual(["users/u1/topicWatches/a", "users/u3/topicWatches/c"]);
  });

  it("checks at most 20 watches at a time, and more than one", async () => {
    let open = 0;
    let peak = 0;
    const s = setup(
      Array.from({ length: 45 }, (_, i) => listing(`users/u${i}/topicWatches/w`, watch())),
      async () => {
        open += 1;
        peak = Math.max(peak, open);
        await new Promise((r) => setTimeout(r, 2));
        open -= 1;
        return true;
      },
    );
    const out = await go(s);
    expect(out.checked).toBe(45);
    expect(peak).toBeGreaterThan(1);
    expect(peak).toBeLessThanOrEqual(20);
  });

  it("counts a failing watch and carries on with the next", async () => {
    const s = setup([listing("users/u1/topicWatches/a", watch()), listing("users/u2/topicWatches/b", watch())]);
    s.finishRun.mockRejectedValueOnce(new Error("boom"));
    const out = await go(s);
    expect(out.failed).toBe(1);
    expect(out.checked).toBe(1);
    expect(s.finishRun).toHaveBeenCalledTimes(2);
  });
});
