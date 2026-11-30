// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import { createLedger, fromInferenceSource, localStorageStore, memoryStore, retentionCutoff, startOfWeek, totalsOf } from "../src/ledger";

describe("ledger retention", () => {
  it("prune drops only rows older than the cutoff and returns how many", async () => {
    const store = memoryStore();
    await store.write([
      { id: "new", at: 2_000, task: "t", where: "lookup", door: "public", sent: "x" },
      { id: "old", at: 500, task: "t", where: "lookup", door: "public", sent: "x" },
      { id: "older", at: 100, task: "t", where: "lookup", door: "public", sent: "x" },
    ]);
    const ledger = createLedger(store);
    expect(await ledger.prune(1_000)).toBe(2);
    expect((await ledger.list()).map((r) => r.id)).toEqual(["new"]);
  });

  it("prune runs after a pending append", async () => {
    const ledger = createLedger(memoryStore());
    const pending = ledger.append({ task: "t", where: "lookup", door: "public", sent: "x" });
    const pruned = ledger.prune(Date.now() + 10_000);
    await pending;
    expect(await pruned).toBe(1);
    expect(await ledger.list()).toEqual([]);
  });

  it("retentionCutoff is local midnight N days back, and null for forever", () => {
    const now = new Date(2026, 10, 30, 15, 0);
    expect(retentionCutoff(30, now)).toBe(new Date(2026, 9, 31).getTime());
    expect(retentionCutoff(7, now)).toBe(new Date(2026, 10, 23).getTime());
    expect(retentionCutoff("forever", now)).toBeNull();
  });
});

const row = (over: Partial<Parameters<ReturnType<typeof createLedger>["append"]>[0]> = {}) => ({
  task: "Find bills in article",
  where: "on-device" as const,
  door: "private" as const,
  sent: "Nothing",
  ...over,
});

describe("createLedger", () => {
  it("lists rows newest first with an id and time", async () => {
    const ledger = createLedger(memoryStore());
    await ledger.append(row({ task: "first" }));
    await ledger.append(row({ task: "second" }));
    const rows = await ledger.list();
    expect(rows.map((r) => r.task)).toEqual(["second", "first"]);
    expect(rows[0]!.id).not.toBe(rows[1]!.id);
    expect(typeof rows[0]!.at).toBe("number");
  });

  it("totals by where, leaving account rows out", async () => {
    const ledger = createLedger(memoryStore());
    await ledger.append(row());
    await ledger.append(row({ where: "lookup", door: "none", sent: "Bill number: H.R. 2, 118th" }));
    await ledger.append(row({ where: "cloud", door: "public", sent: "Public official summary of H.R. 1" }));
    await ledger.append(row({ where: "account", door: "none", sent: "Bill ID: us-118-hr-2" }));
    expect(await ledger.totals()).toEqual({ onDevice: 1, cloud: 1, lookups: 1, articleTextSent: 0 });
  });

  it("computes article text sent from the rows, not a constant", async () => {
    const ledger = createLedger(memoryStore());
    await ledger.append(row({ where: "cloud", door: "private", sent: "Article text" }));
    expect((await ledger.totals()).articleTextSent).toBe(1);
  });

  it("keeps every row when appends run at the same time", async () => {
    const ledger = createLedger(memoryStore());
    await Promise.all(Array.from({ length: 5 }, (_, i) => ledger.append(row({ task: `lookup ${i}` }))));
    expect(await ledger.list()).toHaveLength(5);
  });

  it("clears every row", async () => {
    const ledger = createLedger(memoryStore());
    await ledger.append(row());
    await ledger.clear();
    expect(await ledger.list()).toEqual([]);
  });

  it("keeps at most 5,000 rows", async () => {
    const store = memoryStore();
    await store.write(Array.from({ length: 5000 }, (_, i) => ({ id: `r${i}`, at: i, ...row() })));
    const ledger = createLedger(store);
    await ledger.append(row({ task: "newest" }));
    const rows = await ledger.list();
    expect(rows).toHaveLength(5000);
    expect(rows[0]!.task).toBe("newest");
  });

  it("persists through localStorage", async () => {
    const a = createLedger(localStorageStore("ledger-test"));
    await a.append(row({ task: "saved" }));
    const b = createLedger(localStorageStore("ledger-test"));
    expect((await b.list())[0]!.task).toBe("saved");
  });
});

describe("createLedger mine()", () => {
  const row = (task: string) => ({ task, where: "lookup" as const, door: "none" as const, sent: task });
  it("returns only the rows this instance wrote, while list() returns all", async () => {
    const store = memoryStore();
    const a = createLedger(store);
    const b = createLedger(store);
    await a.append(row("a1"));
    await b.append(row("b1"));
    await a.append(row("a2"));
    expect((await a.mine()).map((r) => r.task)).toEqual(["a2", "a1"]);
    expect((await b.mine()).map((r) => r.task)).toEqual(["b1"]);
    expect(await a.list()).toHaveLength(3);
  });

  it("omits rows that were cleared from the store", async () => {
    const l = createLedger(memoryStore());
    await l.append(row("x"));
    await l.clear();
    expect(await l.mine()).toEqual([]);
  });
});

describe("fromInferenceSource", () => {
  it("maps the SDK values", () => {
    expect(fromInferenceSource("on_device")).toBe("on-device");
    expect(fromInferenceSource("in_cloud")).toBe("cloud");
  });
  it.each([undefined, "", "ON_DEVICE"])("throws on %j", (value) => {
    expect(() => fromInferenceSource(value)).toThrow();
  });
});

describe("approval groups", () => {
  it("counts one approval once, however many calls it made, plus each ungrouped private cloud row", async () => {
    const ledger = createLedger(memoryStore());
    for (let i = 0; i < 3; i++) await ledger.append(row({ where: "cloud", door: "private", group: "g1", sent: `call ${i}` }));
    await ledger.append(row({ where: "cloud", door: "private", sent: "unexpected" }));
    expect((await ledger.totals()).articleTextSent).toBe(2);
  });
  it("counts two groups as two and keeps the group on the stored row", async () => {
    const ledger = createLedger(memoryStore());
    await ledger.append(row({ where: "cloud", door: "private", group: "a" }));
    await ledger.append(row({ where: "cloud", door: "private", group: "b" }));
    expect((await ledger.totals()).articleTextSent).toBe(2);
    expect((await ledger.list())[0]!.group).toBe("b");
  });
});

describe("createLedger.amend", () => {
  it("replaces the sent text of one row; id, time, position and totals stay", async () => {
    const ledger = createLedger(memoryStore());
    const a = await ledger.append(row({ where: "lookup", door: "none", sent: "old" }));
    await ledger.append(row({ sent: "other" }));
    const before = await ledger.list();
    const frozen = JSON.stringify(before);
    const totalsBefore = await ledger.totals();
    await ledger.amend(a.id, { sent: "new" });
    const after = await ledger.list();
    expect(after.map((r) => r.id)).toEqual(before.map((r) => r.id));
    expect(after[1]).toEqual({ ...before[1], sent: "new" });
    expect(after[0]).toEqual(before[0]);
    expect(JSON.stringify(before)).toBe(frozen); // the old row objects were not mutated
    expect(await ledger.totals()).toEqual(totalsBefore);
  });
  it("an unknown id is a no-op that resolves", async () => {
    const ledger = createLedger(memoryStore());
    await ledger.append(row());
    const before = await ledger.list();
    await expect(ledger.amend("nope", { sent: "x" })).resolves.toBeUndefined();
    expect(await ledger.list()).toEqual(before);
  });
  it("runs in the same queue as append: an amend and a concurrent append both land", async () => {
    const ledger = createLedger(memoryStore());
    const a = await ledger.append(row({ sent: "old" }));
    await Promise.all([ledger.amend(a.id, { sent: "new" }), ledger.append(row({ sent: "second" })), ledger.amend(a.id, { sent: "newer" })]);
    const rows = await ledger.list();
    expect(rows.map((r) => r.sent)).toEqual(["second", "newer"]);
  });
});


describe("totalsOf and startOfWeek", () => {
  it("totalsOf gives the same result as totals() on the same rows", async () => {
    const ledger = createLedger(memoryStore());
    await ledger.append(row());
    await ledger.append(row({ where: "cloud", door: "private", sent: "Article text", group: "g1" }));
    await ledger.append(row({ where: "cloud", door: "private", sent: "More article text", group: "g1" }));
    await ledger.append(row({ where: "lookup", door: "public", sent: "Bill ID: us-118-hr-2" }));
    await ledger.append(row({ where: "account", door: "none", sent: "Sign in" }));
    expect(totalsOf(await ledger.list())).toEqual(await ledger.totals());
    expect(totalsOf([])).toEqual({ onDevice: 0, cloud: 0, lookups: 0, articleTextSent: 0 });
  });

  it("startOfWeek is Monday 00:00 local time, for a Monday and for the following Sunday", () => {
    const monday = new Date(2026, 10, 30).getTime();
    expect(startOfWeek(new Date(2026, 10, 30, 12))).toBe(monday);
    expect(startOfWeek(new Date(2026, 11, 6, 23, 59))).toBe(monday);
  });
});
