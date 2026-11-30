import { beforeEach, describe, expect, it, vi } from "vitest";
import { createLedger, memoryStore } from "@sidebar/core";

const calls: string[] = [];
const updateDoc = vi.fn(async (..._a: unknown[]) => void calls.push("update"));
const commit = vi.fn(async () => void calls.push("commit"));
const batchDelete = vi.fn((..._a: unknown[]) => void calls.push("batch.delete"));
const stamp = (d: string) => ({ toDate: () => new Date(d) });
const getDocs = vi.fn(async (ref: { path: string }) => {
  calls.push("getDocs");
  if (ref.path === "users/u1/topicWatches")
    return { docs: [
      { id: "old", data: () => ({ keywords: ["insulin"], where: "us", from: "typed", paused: false, createdAt: stamp("2026-11-01T12:00:00Z"), lastRunAt: stamp("2026-11-30T08:00:00Z"), skipped: [] }), ref: { path: "users/u1/topicWatches/old" } },
      { id: "new", data: () => ({ keywords: ["rent", "tenant notice"], where: "both", from: "article", paused: true, createdAt: stamp("2026-11-20T12:00:00Z"), lastRunAt: stamp("2026-11-30T08:00:00Z"), skipped: ["wi"] }), ref: { path: "users/u1/topicWatches/new" } },
      { id: "broken", data: () => ({ keywords: "not a list" }), ref: { path: "users/u1/topicWatches/broken" } },
    ] };
  const matches = (id: string) => [
    { id: "us-119-hr-1", data: () => ({ billId: "us-119-hr-1", title: "A", foundAt: stamp("2026-11-10T12:00:00Z"), dismissed: false }), ref: { path: `users/u1/topicWatches/${id}/matches/us-119-hr-1` } },
    { id: "us-119-hr-2", data: () => ({ billId: "us-119-hr-2", title: "B", foundAt: stamp("2026-11-12T12:00:00Z"), dismissed: true }), ref: { path: `users/u1/topicWatches/${id}/matches/us-119-hr-2` } },
  ];
  return { docs: matches(ref.path.split("/")[3]!) };
});
vi.mock("firebase/firestore", () => ({
  doc: (_db: unknown, path: string) => ({ path }),
  collection: (_db: unknown, path: string) => ({ path }),
  writeBatch: () => ({ delete: batchDelete, commit }),
  updateDoc,
  getDocs,
}));

const { deleteWatch, dismissMatch, listWatchIds, listWatches, setPaused } = await import("../src/watches/data");

beforeEach(() => {
  vi.clearAllMocks();
  calls.length = 0;
});

describe("watch data", () => {
  it("loads the watches newest first with undismissed matches only, and logs the request first", async () => {
    const ledger = createLedger(memoryStore());
    const list = await listWatches({} as never, "u1", ledger);
    expect(list.map((w) => w.id)).toEqual(["new", "old"]);
    expect(list[0]).toMatchObject({ keywords: ["rent", "tenant notice"], where: "both", from: "article", paused: true, skipped: ["wi"] });
    expect(list[0]!.matches.map((m) => m.billId)).toEqual(["us-119-hr-1"]);
    expect((await ledger.list())[0]).toMatchObject({ task: "Load your topic watches", where: "account", door: "none", sent: "Request for your topic watches and their matches" });
  });

  it("lists every watch id, a damaged document too, without parsing, with a ledger row", async () => {
    const ledger = createLedger(memoryStore());
    expect(await listWatchIds({} as never, "u1", ledger)).toEqual(["old", "new", "broken"]);
    expect((await ledger.list())[0]).toMatchObject({ task: "Load your topic watches", where: "account", door: "none" });
  });

  it("deletes a damaged watch and its matches like any other", async () => {
    const ledger = createLedger(memoryStore());
    await deleteWatch({} as never, "u1", "broken", ledger);
    expect(batchDelete.mock.calls.map((c) => (c[0] as { path: string }).path)).toEqual([
      "users/u1/topicWatches/broken/matches/us-119-hr-1",
      "users/u1/topicWatches/broken/matches/us-119-hr-2",
      "users/u1/topicWatches/broken",
    ]);
  });

  it("pauses and resumes with one field and a ledger row each", async () => {
    const ledger = createLedger(memoryStore());
    await setPaused({} as never, "u1", "w1", true, ledger);
    await setPaused({} as never, "u1", "w1", false, ledger);
    expect(updateDoc).toHaveBeenNthCalledWith(1, { path: "users/u1/topicWatches/w1" }, { paused: true });
    expect(updateDoc).toHaveBeenNthCalledWith(2, { path: "users/u1/topicWatches/w1" }, { paused: false });
    const rows = await ledger.list();
    expect(rows.map((r) => r.task).sort()).toEqual(["Pause topic watch", "Resume topic watch"]);
    expect(rows[0]).toMatchObject({ where: "account", door: "none", sent: "Watch ID: w1" });
  });

  it("dismisses a match by setting only dismissed, naming only the bill ID", async () => {
    const ledger = createLedger(memoryStore());
    await dismissMatch({} as never, "u1", "w1", "us-119-hr-1", ledger);
    expect(updateDoc).toHaveBeenCalledWith({ path: "users/u1/topicWatches/w1/matches/us-119-hr-1" }, { dismissed: true });
    expect((await ledger.list())[0]).toMatchObject({ task: "Dismiss a watch match", sent: "Bill ID: us-119-hr-1" });
  });

  it("deletes every match, dismissed ones too, then the watch, in one batch", async () => {
    const ledger = createLedger(memoryStore());
    await deleteWatch({} as never, "u1", "w1", ledger);
    expect(batchDelete.mock.calls.map((c) => (c[0] as { path: string }).path)).toEqual([
      "users/u1/topicWatches/w1/matches/us-119-hr-1",
      "users/u1/topicWatches/w1/matches/us-119-hr-2",
      "users/u1/topicWatches/w1",
    ]);
    expect(commit).toHaveBeenCalledTimes(1);
    expect((await ledger.list())[0]).toMatchObject({ task: "Delete topic watch", sent: "Watch ID w1 and its 2 listed bills" });
  });
});
