import { describe, expect, it, vi } from "vitest";
import { createLedger, memoryStore } from "@sidebar/core";
import { deleteEverything } from "../src/settings/deleteEverything";
import { memorySettings } from "../src/settings/store";

// Fakes only: nothing here can reach a real Firestore, Auth or storage.
function setup(over: Partial<Parameters<typeof deleteEverything>[0]> = {}) {
  const calls: string[] = [];
  const store = memoryStore();
  const ledger = createLedger(store);
  const settings = memorySettings({ aiMode: "device-only", personalContext: "I rent." });
  const realClear = settings.clear;
  const deps: Parameters<typeof deleteEverything>[0] = {
    online: true,
    loadEntries: async () => [
      { billId: "a", lastSeenActionDate: null, lastSeenActionText: null },
      { billId: "b", lastSeenActionDate: null, lastSeenActionText: null },
    ],
    removeBill: async (id) => void calls.push(`removeBill:${id}`),
    deleteUserDoc: async () => void calls.push("deleteUserDoc"),
    deleteAccount: async () => void calls.push("deleteAccount"),
    ledger,
    settings: { ...settings, clear: async () => (calls.push("settings.clear"), realClear()) },
    ...over,
  };
  return { deps, calls, store, settings, ledger };
}

describe("deleteEverything", () => {
  it("offline: stops at once and touches nothing", async () => {
    const { deps, calls, settings } = setup({ online: false });
    expect(await deleteEverything(deps)).toEqual({ kind: "offline" });
    expect(calls).toEqual([]);
    expect(await settings.get("personalContext")).toBe("I rent.");
  });

  it("done: bills, then the user document, then this copy's device data, then the account, in that order", async () => {
    const { deps, calls, settings, store } = setup();
    const order: string[] = [];
    const ledger = createLedger(store);
    const clear = ledger.clear;
    deps.ledger = { ...ledger, clear: async () => (order.push("ledger.clear"), clear()) } as typeof deps.ledger;
    deps.deleteAccount = async () => void calls.push("deleteAccount");
    expect(await deleteEverything(deps)).toEqual({ kind: "done" });
    expect(calls).toEqual(["removeBill:a", "removeBill:b", "deleteUserDoc", "settings.clear", "deleteAccount"]);
    expect(order).toEqual(["ledger.clear"]);
    expect(await settings.get("personalContext")).toBe("");
    expect(await settings.get("aiMode")).toBe("device-first");
    expect(await store.read()).toEqual([]);
  });

  it("writes one 'Delete your account' row before the ledger is cleared (rule 5)", async () => {
    const { deps } = setup();
    const append = vi.spyOn(deps.ledger, "append");
    await deleteEverything(deps);
    expect(append).toHaveBeenCalledWith({ task: "Delete your account", where: "account", door: "none", sent: "Account deletion request" });
  });

  it("a Firestore rejection on one bill: failed, and nothing on this computer is touched", async () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    const { deps, calls, settings, store } = setup({
      removeBill: async (id) => {
        if (id === "b") throw new Error("permission-denied");
      },
    });
    await store.write([{ id: "1", at: 1, task: "t", where: "lookup", door: "public", sent: "x" }]);
    expect(await deleteEverything(deps)).toEqual({ kind: "failed", stage: "partial" });
    expect(calls).not.toContain("settings.clear");
    expect(calls).not.toContain("deleteAccount");
    expect(await settings.get("personalContext")).toBe("I rent.");
    expect((await store.read()).map((r) => r.id)).toContain("1"); // not cleared
  });

  it("the very first bill fails: nothing was deleted anywhere", async () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    const { deps } = setup({ removeBill: async () => Promise.reject(new Error("permission-denied")) });
    expect(await deleteEverything(deps)).toEqual({ kind: "failed", stage: "none" });
  });

  it("this computer's data cannot be cleared after the account's data is gone: stage local", async () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    const { deps, settings } = setup();
    deps.settings = { ...settings, clear: () => Promise.reject(new Error("blocked")) };
    expect(await deleteEverything(deps)).toEqual({ kind: "failed", stage: "local" });
  });

  it("the docket cannot be listed: failed, nothing touched", async () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    const { deps, calls } = setup({ loadEntries: async () => Promise.reject(new Error("offline")) });
    expect(await deleteEverything(deps)).toEqual({ kind: "failed", stage: "none" });
    expect(calls).toEqual([]);
  });

  it("the user document cannot be deleted: failed, local data kept", async () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    const { deps, calls } = setup({ deleteUserDoc: async () => Promise.reject(new Error("unavailable")) });
    expect(await deleteEverything(deps)).toEqual({ kind: "failed", stage: "partial" });
    expect(calls).not.toContain("settings.clear");
  });

  describe("topic watches", () => {
    const withWatches = (over: Partial<Parameters<typeof deleteEverything>[0]> = {}) => {
      const s = setup();
      s.deps.loadWatchIds = async () => ["w1", "w2"];
      s.deps.deleteWatch = async (id) => void s.calls.push(`deleteWatch:${id}`);
      Object.assign(s.deps, over);
      return s;
    };

    it("deletes every watch after the saved bills and before the user document", async () => {
      const { deps, calls } = withWatches();
      expect(await deleteEverything(deps)).toEqual({ kind: "done" });
      expect(calls).toEqual(["removeBill:a", "removeBill:b", "deleteWatch:w1", "deleteWatch:w2", "deleteUserDoc", "settings.clear", "deleteAccount"]);
    });

    it("a watch that cannot be deleted: failed as partial, the user document and this computer untouched", async () => {
      vi.spyOn(console, "error").mockImplementation(() => undefined);
      const { deps, calls, settings } = withWatches({ deleteWatch: async (id) => { if (id === "w2") throw new Error("denied"); } });
      expect(await deleteEverything(deps)).toEqual({ kind: "failed", stage: "partial" });
      expect(calls).not.toContain("deleteUserDoc");
      expect(calls).not.toContain("settings.clear");
      expect(await settings.get("personalContext")).toBe("I rent.");
    });

    it("the very first watch fails with no bills saved: nothing was deleted anywhere", async () => {
      vi.spyOn(console, "error").mockImplementation(() => undefined);
      const { deps } = withWatches({ loadEntries: async () => [], deleteWatch: async () => Promise.reject(new Error("denied")) });
      expect(await deleteEverything(deps)).toEqual({ kind: "failed", stage: "none" });
    });

    it("the watches cannot be listed: failed, nothing touched", async () => {
      vi.spyOn(console, "error").mockImplementation(() => undefined);
      const { deps, calls } = withWatches({ loadWatchIds: async () => Promise.reject(new Error("offline")), loadEntries: async () => [] });
      expect(await deleteEverything(deps)).toEqual({ kind: "failed", stage: "none" });
      expect(calls).toEqual([]);
    });

    it("the later outcomes still hold: stale anonymous sign-in leaves only an empty account", async () => {
      const stale = Object.assign(new Error("stale"), { code: "auth/requires-recent-login" });
      const { deps, calls } = withWatches({ deleteAccount: async () => Promise.reject(stale) });
      expect(await deleteEverything(deps)).toEqual({ kind: "anonymous-left" });
      expect(calls).toContain("deleteWatch:w1");
    });
  });

  const stale = () => Object.assign(new Error("stale"), { code: "auth/requires-recent-login" });

  it("anonymous account, stale sign-in: the data is gone and an empty anonymous account remains (no 'sign in again')", async () => {
    const { deps, calls, settings } = setup({ deleteAccount: async () => Promise.reject(stale()) });
    expect(await deleteEverything(deps)).toEqual({ kind: "anonymous-left" });
    expect(calls).toContain("settings.clear");
    expect(await settings.get("personalContext")).toBe("");
  });

  it("Google account, stale sign-in: asks Google to confirm, then deletes the account once more", async () => {
    let attempts = 0;
    const calls: string[] = [];
    const { deps } = setup({
      deleteAccount: async () => {
        calls.push("deleteAccount");
        if (attempts++ === 0) throw stale();
      },
      reauthenticate: async () => void calls.push("reauthenticate"),
    });
    expect(await deleteEverything(deps)).toEqual({ kind: "done" });
    expect(calls).toEqual(["deleteAccount", "reauthenticate", "deleteAccount"]);
  });

  it("Google account, confirmation not completed: relogin, data already deleted, the account remains", async () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    const { deps, settings } = setup({ deleteAccount: async () => Promise.reject(stale()), reauthenticate: async () => Promise.reject(new Error("popup closed")) });
    expect(await deleteEverything(deps)).toEqual({ kind: "relogin" });
    expect(await settings.get("personalContext")).toBe("");
  });

  it("Google account, confirmed but the second attempt fails: the account could not be deleted", async () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    let n = 0;
    const { deps } = setup({
      deleteAccount: async () => Promise.reject(n++ === 0 ? stale() : Object.assign(new Error("net"), { code: "auth/network-request-failed" })),
      reauthenticate: async () => undefined,
    });
    expect(await deleteEverything(deps)).toEqual({ kind: "failed", stage: "account" });
  });

  it("a stale sign-in is never retried more than once", async () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    const deleteAccount = vi.fn(async () => Promise.reject(stale()));
    const { deps } = setup({ deleteAccount, reauthenticate: async () => undefined });
    await deleteEverything(deps);
    expect(deleteAccount).toHaveBeenCalledTimes(2);
  });

  it("any other account error is failed", async () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    const { deps } = setup({ deleteAccount: async () => Promise.reject(Object.assign(new Error("x"), { code: "auth/network-request-failed" })) });
    expect(await deleteEverything(deps)).toEqual({ kind: "failed", stage: "account" });
  });
});
