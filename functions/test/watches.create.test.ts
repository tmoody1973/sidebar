import { describe, expect, it, vi } from "vitest";
import * as logger from "firebase-functions/logger";
import { createWatchHandler } from "../src/watches/create";
import type { NewMatch, NewWatch, WatchStore } from "../src/watches/types";
import type { RelatedDeps } from "../src/searchRelated";
import type { IndexedBill } from "../src/index/types";

vi.mock("firebase-functions/logger", async (orig) => ({ ...(await orig<typeof import("firebase-functions/logger")>()), warn: vi.fn(), error: vi.fn(), info: vi.fn() }));

const NOW = new Date("2026-11-30T12:00:00Z");
const bill = (billId: string, title: string, subjects: string[] = []): IndexedBill => ({ billId, title, lines: [], subjects, sponsorId: null, updated: "2026-11-01" });
const US_INDEX = [
  ...Array.from({ length: 7 }, (_, i) => bill(`us-119-hr-${i + 1}`, `Public school funding formula ${i + 1}`, ["Education"])),
  bill("us-119-hr-50", "Unrelated bridges"),
  bill("us-119-s-9", "Voucher program for private schools"),
  ...Array.from({ length: 30 }, (_, i) => bill(`us-119-hr-${100 + i}`, `Filler ${i}`)),
];
const WI_INDEX = [bill("wi-2025-ab-50", "School funding in Wisconsin", ["Education"]), ...Array.from({ length: 30 }, (_, i) => bill(`wi-2025-sb-${i + 1}`, `Filler ${i}`))];

function related(over: Partial<RelatedDeps> = {}): RelatedDeps {
  return {
    keys: { congress: "k", openStates: "k" },
    fetchJson: vi.fn(async () => ({ status: 500, body: {} })),
    now: () => NOW,
    allowFetch: () => false,
    memberCache: { get: vi.fn(async () => null), set: vi.fn(async () => {}) },
    searchCache: { get: vi.fn(async () => null), set: vi.fn(async () => {}) },
    indexStore: {
      read: vi.fn(async (id: string) => (id === "us-119" ? { builtAt: NOW.getTime(), bills: US_INDEX } : id === "wi-2025" ? { builtAt: NOW.getTime(), bills: WI_INDEX } : null)),
    },
    ...over,
  };
}
function store(over: Partial<WatchStore> = {}) {
  const created: { uid: string; watch: NewWatch; matches: NewMatch[] }[] = [];
  const s: WatchStore = {
    count: vi.fn(async () => 0),
    findSame: vi.fn(async () => null),
    create: vi.fn(async (uid, watch, matches) => (created.push({ uid, watch, matches }), "w-new")),
    listAll: () => (async function* () {})(),
    finishRun: vi.fn(async () => true),
    ...over,
  };
  return { s, created };
}
const run = (data: unknown, o: { uid?: string | undefined; rel?: RelatedDeps; st?: WatchStore; allow?: boolean } = {}) =>
  createWatchHandler(data, "uid" in o ? o.uid : "u1", { related: o.rel ?? related(), store: o.st ?? store().s, allow: () => o.allow ?? true, now: () => NOW });
const GOOD = { keywords: ["school funding", "voucher"], where: "both", from: "typed" };

describe("createWatchHandler: refusals", () => {
  it("needs a signed-in reader", async () => {
    await expect(run(GOOD, { uid: undefined })).rejects.toMatchObject({ code: "unauthenticated" });
  });

  it.each([
    [[], "empty"],
    [["the bill"], "no content word"],
    [["act"], "one function word"],
    [['"insulin" prices'], "quotes"],
    [["price: cap"], "colon"],
    [["x".repeat(41)], "too long"],
    [["a1", "b1", "c1", "d1", "e1", "f1"], "six phrases"],
    [["Sen. Baldwin"], "honorific"],
    [["Tammy Baldwin"], "a member's name"],
    [["Bernie Sanders"], "a nickname and surname"],
    [["rent, tenant"], "a comma inside a phrase"],
    [[7], "not a string"],
  ])("refuses %j (%s) with invalid-argument and writes nothing", async (keywords, _why) => {
    const { s } = store();
    await expect(run({ ...GOOD, keywords }, { st: s })).rejects.toMatchObject({ code: "invalid-argument" });
    expect(s.create).not.toHaveBeenCalled();
  });

  it.each([{ where: "mars" }, { from: "elsewhere" }, { keywords: "school" }])("refuses bad options %j", async (bad) => {
    await expect(run({ ...GOOD, ...bad })).rejects.toMatchObject({ code: "invalid-argument" });
  });

  it("refuses an 11th watch", async () => {
    const { s } = store({ count: vi.fn(async () => 10) });
    await expect(run(GOOD, { st: s })).rejects.toMatchObject({ code: "resource-exhausted", message: "You have 10 topic watches. Delete one to add another." });
    expect(s.create).not.toHaveBeenCalled();
  });

  it("refuses the 21st call of a day", async () => {
    await expect(run(GOOD, { allow: false })).rejects.toMatchObject({ code: "resource-exhausted" });
  });
});

describe("createWatchHandler: creating", () => {
  it("returns the old watch for the same words and place, writing nothing", async () => {
    const { s } = store({ findSame: vi.fn(async () => "w-old") });
    expect(await run(GOOD, { st: s })).toEqual({ watchId: "w-old", matches: 0, existing: true });
    expect(s.create).not.toHaveBeenCalled();
  });

  it("saves the words as typed and the matching bills from both places, at most 5 each, best first", async () => {
    const { s, created } = store();
    const rel = related();
    const out = await run(GOOD, { st: s, rel });
    const [saved] = created;
    expect(saved!.watch).toEqual({ keywords: ["school funding", "voucher"], where: "both", from: "typed", paused: false, createdAt: NOW, lastRunAt: NOW, skipped: [] });
    const ids = saved!.matches.map((m) => m.billId);
    expect(ids.filter((i) => i.startsWith("us-"))).toHaveLength(5); // 8 federal bills match; the top 5 are kept
    expect(ids).toContain("wi-2025-ab-50");
    expect(ids).not.toContain("us-119-hr-50");
    expect(saved!.matches.every((m) => m.foundAt.getTime() === NOW.getTime())).toBe(true);
    expect(out).toEqual({ watchId: "w-new", matches: ids.length, existing: false });
    expect(rel.indexStore.read).toHaveBeenCalled();
  });

  it("searches only the chosen place", async () => {
    const { s, created } = store();
    await run({ ...GOOD, where: "wi" }, { st: s });
    expect(created[0]!.matches.every((m) => m.billId.startsWith("wi-"))).toBe(true);
    expect(created[0]!.watch.skipped).toEqual([]);
  });

  it("records a place whose search failed as skipped, and still saves the other", async () => {
    const { s, created } = store();
    const rel = related({ indexStore: { read: vi.fn(async (id: string) => (id === "us-119" ? { builtAt: NOW.getTime(), bills: US_INDEX } : null)) } });
    await run(GOOD, { st: s, rel });
    expect(created[0]!.watch.skipped).toEqual(["wi"]);
    expect(created[0]!.matches.length).toBeGreaterThan(0);
  });

  it("keeps article as the origin", async () => {
    const { s, created } = store();
    await run({ ...GOOD, from: "article" }, { st: s });
    expect(created[0]!.watch.from).toBe("article");
  });

  it("never logs a keyword or an account", async () => {
    const { s } = store();
    await run(GOOD, { st: s, rel: related({ indexStore: { read: vi.fn(async () => null) } }) });
    const logged = JSON.stringify([vi.mocked(logger.warn).mock.calls, vi.mocked(logger.error).mock.calls, vi.mocked(logger.info).mock.calls]);
    expect(logged).not.toMatch(/school|voucher|u1/);
  });
});
