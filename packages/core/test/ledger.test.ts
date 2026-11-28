// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import { createLedger, fromInferenceSource, localStorageStore, memoryStore } from "../src/ledger";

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

describe("fromInferenceSource", () => {
  it("maps the SDK values", () => {
    expect(fromInferenceSource("on_device")).toBe("on-device");
    expect(fromInferenceSource("in_cloud")).toBe("cloud");
  });
  it.each([undefined, "", "ON_DEVICE"])("throws on %j", (value) => {
    expect(() => fromInferenceSource(value)).toThrow();
  });
});
