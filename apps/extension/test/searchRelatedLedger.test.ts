import { beforeEach, describe, expect, it, vi } from "vitest";

// The real searchRelated of firebase.ts, with every Firebase module faked: what it sends and which row it writes.
const h = vi.hoisted(() => ({ call: vi.fn(), rows: [] as { sent: string }[] }));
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
  return { ...core, chromeStorageStore: () => core.memoryStore(), createLedger: () => ({ append: async (r: { sent: string }) => void h.rows.push(r) }) };
});

import { searchRelated } from "../src/firebase";

const live = (place: "us" | "wi") => (place === "us" ? "Congress.gov and GovInfo" : "Open States");
const req = (jurisdiction: "us" | "wi") => ({ jurisdiction, keywords: ["rent"], memberIds: [], withSource: true as const });

describe("searchRelated (firebase.ts): the row states where the answer came from", () => {
  beforeEach(() => { h.call.mockReset(); h.rows.length = 0; });

  it("an index answer, even an empty one, writes the index row, once", async () => {
    h.call.mockResolvedValue({ data: { source: "index", bills: [] } });
    await searchRelated(req("us"));
    expect(h.rows.map((r) => r.sent)).toEqual(["Search words chosen on your device: rent. Sidebar's server then searched Sidebar's index of Congress.gov records."]);
    h.rows.length = 0;
    await searchRelated(req("wi"));
    expect(h.rows[0]!.sent).toContain("searched Sidebar's index of the Wisconsin Legislature's subject index.");
  });

  it("a live answer, a bare array and a failed call all write today's live wording; the request is sent as given", async () => {
    h.call.mockResolvedValueOnce({ data: { source: "live", bills: [] } }).mockResolvedValueOnce({ data: [] }).mockRejectedValueOnce(new Error("down"));
    await searchRelated(req("wi"));
    await searchRelated(req("wi"));
    await expect(searchRelated({ ...req("us"), policyAreas: ["Animals"], chosenBy: "cloud" })).rejects.toThrow("down");
    expect(h.rows.map((r) => r.sent)).toEqual([
      `Search words chosen on your device: rent. Sidebar's server then searched ${live("wi")}.`,
      `Search words chosen on your device: rent. Sidebar's server then searched ${live("wi")}.`,
      `Search words chosen by the cloud model: rent. Sidebar's server then searched ${live("us")}.`,
    ]);
    expect(h.call).toHaveBeenLastCalledWith({ jurisdiction: "us", keywords: ["rent"], memberIds: [], withSource: true, policyAreas: ["Animals"] });
  });
});
