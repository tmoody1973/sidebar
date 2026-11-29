import { beforeEach, describe, expect, it, vi } from "vitest";
import { createLedger, memoryStore, type BillRecord } from "@sidebar/core";

const setDoc = vi.fn(async () => {});
const updateDoc = vi.fn(async () => {});
vi.mock("firebase/firestore", () => ({
  doc: (_db: unknown, path: string) => ({ path }),
  collection: (_db: unknown, path: string) => ({ path }),
  serverTimestamp: () => "SERVER_TIME",
  setDoc,
  updateDoc,
  deleteDoc: vi.fn(async () => {}),
  getDocs: vi.fn(async () => ({ docs: [] })),
}));

const { saveBill, markSeen, copyEntry } = await import("../src/docket/data");
const record = { billId: "us-119-hr-1", latestAction: { date: "2025-07-04", text: "Became Public Law No: 119-21." } } as BillRecord;

beforeEach(() => vi.clearAllMocks());

describe("docket data", () => {
  it("saves exactly the four allowed fields and logs the bill ID", async () => {
    const ledger = createLedger(memoryStore());
    await saveBill({} as never, "u1", record, ledger);
    expect(setDoc).toHaveBeenCalledWith({ path: "users/u1/docket/us-119-hr-1" }, {
      billId: "us-119-hr-1",
      savedAt: "SERVER_TIME",
      lastSeenActionDate: "2025-07-04",
      lastSeenActionText: "Became Public Law No: 119-21.",
    });
    expect((await ledger.list())[0]).toMatchObject({ where: "account", sent: "Bill ID: us-119-hr-1" });
  });

  it("marks a bill seen by updating only the two last-seen fields", async () => {
    await markSeen({} as never, "u1", record);
    expect(updateDoc).toHaveBeenCalledWith({ path: "users/u1/docket/us-119-hr-1" }, { lastSeenActionDate: "2025-07-04", lastSeenActionText: "Became Public Law No: 119-21." });
  });

  it("copies one entry with exactly the four fields and a ledger row naming only the bill ID", async () => {
    const ledger = createLedger(memoryStore());
    await copyEntry({} as never, "g1", { billId: "us-119-hr-1", lastSeenActionDate: "2025-07-04", lastSeenActionText: "Became Public Law No: 119-21." }, ledger);
    expect(setDoc).toHaveBeenCalledWith({ path: "users/g1/docket/us-119-hr-1" }, {
      billId: "us-119-hr-1",
      savedAt: "SERVER_TIME",
      lastSeenActionDate: "2025-07-04",
      lastSeenActionText: "Became Public Law No: 119-21.",
    });
    expect((await ledger.list())[0]).toMatchObject({ task: "Save to docket", where: "account", door: "none", sent: "Bill ID: us-119-hr-1" });
  });
});
