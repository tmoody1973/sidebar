import { beforeEach, describe, expect, it, vi } from "vitest";

// The real searchRelated of firebase.ts, with every Firebase module faked: what it sends and which row it writes.
type Row = { id: string; sent: string };
const h = vi.hoisted(() => ({ call: vi.fn(), rows: [] as { id: string; sent: string }[], amendFails: false, appendFails: false }));
vi.mock("firebase/app", () => ({ initializeApp: () => ({}) }));
vi.mock("firebase/app-check", () => ({ CustomProvider: class {}, initializeAppCheck: () => ({}) }));
vi.mock("firebase/auth/web-extension", () => ({ getAuth: () => ({ authStateReady: async () => {}, currentUser: { uid: "u" } }), signInAnonymously: vi.fn() }));
vi.mock("firebase/firestore", () => ({ getFirestore: () => ({}) }));
vi.mock("firebase/functions", () => ({ getFunctions: () => ({}), httpsCallable: () => h.call }));
vi.mock("firebase/remote-config", () => ({ fetchAndActivate: vi.fn(), getRemoteConfig: () => ({}), getValue: vi.fn() }));
vi.mock("@sidebar/ui", () => ({ chromeStorageAiMode: () => ({ get: async () => "device-first" }) }));
vi.mock("@sidebar/ai", () => ({ DEFAULT_AI_CONFIG: {}, initAi: vi.fn() }));
vi.mock("@sidebar/core", async (orig) => {
  const core = await orig<typeof import("@sidebar/core")>();
  return {
    ...core,
    chromeStorageStore: () => core.memoryStore(),
    // A list-backed ledger with the real append/amend contract: newest first, amend replaces `sent` in place.
    createLedger: () => ({
      append: async (r: { sent: string }) => {
        if (h.appendFails) throw new Error("ledger down");
        const row = { ...r, id: `row-${h.rows.length + 1}` };
        h.rows.unshift(row);
        return row;
      },
      amend: async (id: string, patch: { sent: string }) => {
        if (h.amendFails) throw new Error("amend failed");
        const i = h.rows.findIndex((x) => x.id === id);
        if (i >= 0) h.rows[i] = { ...h.rows[i]!, ...patch };
      },
    }),
  };
});

import { searchRelated } from "../src/firebase";

const LIVE = { us: "Congress.gov and GovInfo", wi: "Open States" };
const liveRow = (place: "us" | "wi", extra = "") => `Search words chosen on your device: rent.${extra} Sidebar's server then searched ${LIVE[place]}.`;
const req = (jurisdiction: "us" | "wi") => ({ jurisdiction, keywords: ["rent"], memberIds: [], withSource: true as const });
const sents = () => h.rows.map((r: Row) => r.sent);

describe("searchRelated (firebase.ts): the row exists before the words leave and is corrected to the true source", () => {
  beforeEach(() => { h.call.mockReset(); h.rows.length = 0; h.amendFails = false; h.appendFails = false; });

  it("while the call is pending the row already exists with the live wording; an index answer amends that same row", async () => {
    let finish!: (v: unknown) => void;
    h.call.mockReturnValue(new Promise((r) => (finish = r)));
    const pending = searchRelated(req("us"));
    await vi.waitFor(() => expect(h.call).toHaveBeenCalled());
    expect(sents()).toEqual([liveRow("us")]);
    const id = h.rows[0]!.id;
    finish({ data: { source: "index", bills: [] } }); // an empty index answer is amended too
    await pending;
    expect(h.rows).toEqual([{ id, task: "Search for related bills", where: "lookup", door: "none", sent: "Search words chosen on your device: rent. Sidebar's server then searched Sidebar's index of Congress.gov records." }]);
  });

  it("a wi index answer names the Wisconsin subject index", async () => {
    h.call.mockResolvedValue({ data: { source: "index", bills: [] } });
    await searchRelated(req("wi"));
    expect(sents()).toEqual(["Search words chosen on your device: rent. Sidebar's server then searched Sidebar's index of the Wisconsin Legislature's subject index."]);
  });

  it("a live answer, a bare array, an unknown source and a failed call leave the row as written; the request is sent as given", async () => {
    h.call.mockResolvedValueOnce({ data: { source: "live", bills: [] } }).mockResolvedValueOnce({ data: [] }).mockResolvedValueOnce({ data: { source: "???", bills: [] } }).mockRejectedValueOnce(new Error("down"));
    await searchRelated(req("wi"));
    await searchRelated(req("wi"));
    await searchRelated(req("wi"));
    await expect(searchRelated({ ...req("us"), policyAreas: ["Animals"], chosenBy: "cloud" })).rejects.toThrow("down");
    expect(sents()).toEqual([
      "Search words chosen by the cloud model: rent. Policy areas: Animals. Sidebar's server then searched Congress.gov and GovInfo.",
      liveRow("wi"), liveRow("wi"), liveRow("wi"),
    ]);
    expect(h.call).toHaveBeenLastCalledWith({ jurisdiction: "us", keywords: ["rent"], memberIds: [], withSource: true, policyAreas: ["Animals"] });
  });

  it("policy areas are in the row only for a request that sent them, in the order sent, after member IDs", async () => {
    h.call.mockResolvedValue({ data: [] });
    await searchRelated({ ...req("us"), memberIds: ["F000454"], policyAreas: ["Arts, Culture, Religion", "Animals"] });
    await searchRelated(req("wi"));
    expect(sents()).toEqual([liveRow("wi"), liveRow("us", " Member IDs: F000454. Policy areas: Arts, Culture, Religion; Animals.")]);
  });

  it("an amend that throws neither fails the search nor hides the answer; the row keeps the live wording", async () => {
    h.amendFails = true;
    const answer = { data: { source: "index", bills: [{ billId: "us-119-hr-1" }] } };
    h.call.mockResolvedValue(answer);
    expect((await searchRelated(req("us"))) as unknown).toEqual(answer.data);
    expect(sents()).toEqual([liveRow("us")]);
  });

  it("an amend that throws does not mask a call error", async () => {
    h.amendFails = true;
    h.call.mockRejectedValue(new Error("down"));
    await expect(searchRelated(req("us"))).rejects.toThrow("down");
  });

  it("if the first append fails, the search fails before anything is sent, as before this task", async () => {
    h.appendFails = true;
    await expect(searchRelated(req("us"))).rejects.toThrow("ledger down");
    expect(h.call).not.toHaveBeenCalled();
  });
});
