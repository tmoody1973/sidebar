// Visual and end-to-end fixture: stands in for ../src/services (vite.e2e.config.ts aliases it). Holds the designs' sample data.
// Not part of the production bundle. `?fake=loading|empty|error` (read once) makes the lists never settle, come back empty, or fail.
import { createLedger, memoryStore, type BillAction, type BillRecord, type LedgerRow } from "@sidebar/core";
import type { ModelStatus } from "@sidebar/ai";
import { deleteEverything, exportData, localStorageAiMode, localStorageConsent, localStorageSettings, type DocketEntry, type SettingsStore, type Watch } from "@sidebar/ui";
import type { Services } from "../src/services";
import { SIGNED_OUT, SIGN_OUT_FAILED } from "../src/signOutMessages";

const FAKE = new URLSearchParams(globalThis.location?.search ?? "").get("fake");

const action = (date: string, text: string, classification: string[] = [], chamber: string | null = null): BillAction => ({ date, text, code: null, classification, chamber });
const INTRODUCED_HOUSE = action("2025-03-04", "Introduced in House");

interface Spec {
  id: string;
  number: string;
  title: string;
  origin: BillRecord["originChamber"];
  actions: BillAction[];
  policyArea: string | null;
  lawNumber?: string;
  /** Only H.R. 1234 carries the designs' sample sponsor, cosponsors and summary. */
  sample?: { sponsor: string; cosponsors: number; summary: string };
}

// Latest-action dates follow the plan: 2026 except S. 456 (2025-10-02) and H.R. 2210 (2025-09-14).
const SPECS: Spec[] = [
  { id: "us-119-hr-1234", number: "H.R. 1234", title: "Insulin Price Cap Act", origin: "House", policyArea: "Health", sample: { sponsor: "Rep. Dana Whitfield", cosponsors: 42, summary: "The official summary of H.R. 1234, a sample." },
    actions: [
      action("2026-03-04", "Introduced in House"),
      action("2026-03-06", "Referred to the House Committee on Energy and Commerce."),
      action("2026-09-30", "Subcommittee Hearings Held."),
      action("2026-11-19", "Reported by the Committee on Energy and Commerce"),
    ],
  },
  { id: "us-119-s-456", number: "S. 456", title: "Prescription Price Transparency Act", origin: "Senate", policyArea: "Health", actions: [action("2025-10-02", "Introduced in Senate")] },
  { id: "wi-2025-sb-301", number: "SB 301", title: "Pharmacy benefit manager rules", origin: "Senate", policyArea: null, actions: [action("2026-03-11", "Passed Senate", ["passage"], "Senate")] },
  {
    id: "wi-2025-ab-50",
    number: "AB 50",
    title: "Notice period for rent increases",
    origin: "Assembly",
    policyArea: null,
    actions: [action("2026-02-20", "Referred to committee on Housing and Real Estate", ["referral-committee"], "Assembly"), action("2026-11-24", "Public hearing held", [], "Assembly")],
  },
  { id: "wi-2025-sb-212", number: "SB 212", title: "Local rent regulation authority", origin: "Senate", policyArea: null, actions: [action("2026-01-30", "Introduced", ["introduction"], "Senate")] },
  { id: "us-119-hr-2210", number: "H.R. 2210", title: "School Meals Expansion Act", origin: "House", policyArea: "Education", actions: [action("2025-09-14", "Introduced in House")] },
  {
    id: "wi-2025-ab-118",
    number: "AB 118",
    title: "School funding formula changes",
    origin: "Assembly",
    policyArea: null,
    actions: [action("2026-03-28", "Signed by the Governor", ["executive-signature"], "Assembly")],
  },
  { id: "us-119-hr-5", number: "H.R. 5", title: "Sample Records Act", origin: "House", policyArea: "Government Operations and Politics", actions: [action("2026-11-02", "Introduced in House")] },
];

function record(spec: Spec): BillRecord {
  const us = spec.id.startsWith("us-");
  const latest = spec.actions[spec.actions.length - 1]!;
  return {
    billId: spec.id,
    jurisdiction: us ? "us" : "wi",
    congressOrSession: us ? 119 : 2025,
    displayNumber: spec.number,
    title: spec.title,
    shortTitle: null,
    otherTitles: [],
    policyArea: spec.policyArea,
    sponsor: spec.sample ? { name: spec.sample.sponsor, party: null, state: null, district: null, url: null } : null,
    cosponsorCount: spec.sample?.cosponsors ?? null,
    originChamber: spec.origin,
    actions: spec.actions,
    latestAction: { date: latest.date, text: latest.text },
    lawNumber: spec.lawNumber ?? null,
    summaryText: spec.sample?.summary ?? null,
    officialUrl: us ? "https://www.congress.gov/" : "https://docs.legis.wisconsin.gov/",
    sessionEnded: false,
    source: us ? "congress.gov" : "openstates",
    fetchedAt: new Date(2026, 10, 30).getTime(),
  };
}

const RECORDS = new Map(SPECS.map((s) => [s.id, record(s)]));
const SAVED = ["us-119-hr-1234", "us-119-s-456", "wi-2025-sb-301", "wi-2025-ab-50", "wi-2025-sb-212", "us-119-hr-2210", "wi-2025-ab-118"];

function entryFor(id: string): DocketEntry {
  const r = RECORDS.get(id)!;
  // H.R. 1234 was last looked at on its introduction; AB 50 at its referral. Every other bill is unchanged.
  const seen = id === "us-119-hr-1234" ? r.actions[0] : id === "wi-2025-ab-50" ? r.actions[0] : r.latestAction;
  return { billId: id, lastSeenActionDate: seen?.date ?? null, lastSeenActionText: seen?.text ?? null };
}

const never = <T,>() => new Promise<T>(() => undefined);
const code = (c: string) => Object.assign(new Error(c), { code: c });

const at = (day: number, h: number, m: number, s = 0) => new Date(2026, 10, day, h, m, s).getTime();
const seed = (id: string, when: number, task: string, where: LedgerRow["where"], door: LedgerRow["door"], sent: string, group?: string): LedgerRow => ({
  id,
  at: when,
  task,
  where,
  door,
  sent,
  ...(group ? { group } : {}),
});
// Newest first, as the real store keeps them.
const SEED_ROWS: LedgerRow[] = [
  seed("r7", at(30, 10, 7), "Answer question on full bill text", "cloud", "private", "Public text of AB 50 and your question. You approved this.", "ask-1"),
  seed("r6", at(30, 10, 5), "Search related bills", "lookup", "public", "Keywords: rent increases, tenant notice, Wisconsin"),
  seed("r5", at(30, 9, 43), "What this means for you", "on-device", "private", "Nothing"),
  seed("r4", at(30, 9, 42, 2), "Write plain-language summary", "on-device", "private", "Nothing"),
  seed("r3", at(30, 9, 42, 1), "Fetch official record", "lookup", "public", "Bill number: H.R. 1234"),
  seed("r2", at(30, 9, 42, 0), "Find bills in article", "on-device", "private", "Nothing"),
  seed("r1", at(28, 16, 15), "Fetch official record", "lookup", "public", "Bill number: S. 456"),
];

function makeLedger() {
  const store = memoryStore();
  const base = createLedger(store);
  if (FAKE === null) void store.write(SEED_ROWS);
  if (FAKE === "loading") return { ...base, list: () => never<LedgerRow[]>(), totals: () => never<Awaited<ReturnType<typeof base.totals>>>() };
  if (FAKE === "error") return { ...base, list: () => Promise.reject(new Error("fake ledger failure")), totals: () => Promise.reject(new Error("fake ledger failure")) };
  return base;
}

// `?model=available|downloadable|downloading|unavailable|no-interface|fails` sets what Chrome says about the on-device model
// (default available). A download walks 25%, 62%, 100%, then the model is available; `fails` rejects it instead.
type FakeModel = ModelStatus;
const MODEL_PARAM = new URLSearchParams(globalThis.location?.search ?? "").get("model");
let modelNow: FakeModel = (["available", "downloadable", "downloading", "unavailable", "no-interface"] as const).find((s) => s === MODEL_PARAM) ?? (MODEL_PARAM === "fails" ? "downloadable" : "available");
const pause = (ms: number) => new Promise((r) => setTimeout(r, ms));
const prepareFake: Services["prepareModel"] = async (onProgress) => {
  modelNow = "downloading";
  for (const fraction of [0.25, 0.62]) {
    await pause(500);
    onProgress(fraction);
  }
  if (MODEL_PARAM === "fails") {
    await pause(500);
    modelNow = "downloadable";
    throw new Error("fake download failure");
  }
  await pause(500);
  onProgress(1);
  await pause(1200);
  modelNow = "available";
};

// `?settings=broken`: the device store cannot be read (blocked storage), to show every row's error state.
const brokenSettings = (): SettingsStore => ({
  get: () => Promise.reject(new Error("fake settings read failure")),
  set: () => Promise.reject(new Error("fake settings write failure")),
  subscribe: () => () => undefined,
  clear: () => Promise.reject(new Error("fake settings failure")),
});

const fakeLedger = makeLedger();
const fakeSettings: SettingsStore = new URLSearchParams(globalThis.location?.search ?? "").get("settings") === "broken" ? brokenSettings() : localStorageSettings();
// The Topic watches design's two watches and four matches. "Last checked" is always today at 2:00 AM, so the page reads "today, 2:00 AM".
// H.R. 1234 and AB 50 have an official action after the day they were found (Moved); S. 456 and SB 212 do not (New).
const checkedToday = () => new Date(new Date().setHours(2, 0, 0, 0));
let fakeWatches: Watch[] = [
  {
    id: "w-ins", keywords: ["insulin prices"], where: "us", from: "typed", paused: false, createdAt: new Date(2026, 10, 12, 9), lastRunAt: checkedToday(), skipped: [],
    matches: [
      { billId: "us-119-hr-1234", title: "Insulin Price Cap Act", foundAt: new Date(2026, 10, 12, 2) },
      { billId: "us-119-s-456", title: "Prescription Price Transparency Act", foundAt: new Date(2026, 10, 12, 2) },
    ],
  },
  {
    id: "w-rent", keywords: ["rent increases", "tenant notice"], where: "both", from: "article", paused: false, createdAt: new Date(2026, 10, 24, 9), lastRunAt: checkedToday(), skipped: [],
    matches: [
      { billId: "wi-2025-sb-212", title: "Local rent regulation authority", foundAt: new Date(2026, 10, 25, 2) },
      { billId: "wi-2025-ab-50", title: "Notice period for rent increases", foundAt: new Date(2026, 10, 20, 2) },
    ],
  },
];
// A new watch lists two school bills at once, as the real function lists what matches now.
const NEW_WATCH_MATCHES = ["us-119-hr-2210", "wi-2025-ab-118"];
const newestFirst = (all: Watch[]) => [...all].sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());

export const services: Services = {
  ledger: fakeLedger,
  ready: async () => ({ message: null }),
  watchUser: (cb) => {
    cb({ email: "reader@example.com", hasGoogle: true });
    return () => undefined;
  },
  signInWithGoogle: async () => ({ message: null, docketChanged: false }),
  // Fake only: nothing is signed out. `?signout=fails` shows the failure line.
  signOut: async () =>
    new URLSearchParams(globalThis.location?.search ?? "").get("signout") === "fails"
      ? { message: SIGN_OUT_FAILED, docketChanged: false }
      : { message: SIGNED_OUT, docketChanged: true },
  loadEntries: async () => {
    if (FAKE === "loading") return never<DocketEntry[]>();
    if (FAKE === "empty" || new URLSearchParams(globalThis.location?.search ?? "").has("deleted")) return [];
    if (FAKE === "error") throw new Error("fake docket failure");
    return SAVED.map(entryFor);
  },
  lookupBill: async (billId) => {
    const found = RECORDS.get(billId);
    if (found) return found;
    if (billId === "us-119-s-999") throw code("functions/not-found");
    throw code("functions/internal");
  },
  addBill: async () => undefined,
  removeBill: async (billId) => {
    if (billId === "wi-2025-sb-212") throw new Error("fake remove failure");
  },
  markSeen: async () => undefined,
  modelStatus: async () => modelNow,
  settings: fakeSettings,
  prepareModel: prepareFake,
  // The real export and delete orchestration, wired to fakes only: nothing here can reach Firestore, Auth or a real account.
  exportData: async () => exportData({ settings: fakeSettings, ledger: fakeLedger, loadEntries: async () => SAVED.map(entryFor), now: new Date(2026, 10, 30, 12) }),
  deleteEverything: async () =>
    deleteEverything({
      online: true,
      loadEntries: async () => SAVED.map(entryFor),
      removeBill: async () => undefined,
      deleteUserDoc: async () => undefined,
      deleteAccount: async () => undefined,
      ledger: fakeLedger,
      settings: fakeSettings,
    }),
  loadWatches: async () => {
    if (FAKE === "loading") return never<Watch[]>();
    if (FAKE === "empty") return [];
    if (FAKE === "error") throw new Error("fake watches failure");
    return newestFirst(fakeWatches);
  },
  createWatch: async ({ keywords, where, from }) => {
    const same = fakeWatches.find((w) => w.where === where && w.keywords.join("|").toLowerCase() === keywords.join("|").toLowerCase());
    if (same) return { watchId: same.id, matches: 0, existing: true };
    const now = new Date();
    const matches = NEW_WATCH_MATCHES.map((billId) => ({ billId, title: RECORDS.get(billId)!.title, foundAt: now }));
    fakeWatches = [...fakeWatches, { id: `w-${fakeWatches.length + 1}`, keywords, where, from, paused: false, createdAt: now, lastRunAt: now, skipped: [], matches }];
    return { watchId: `w-${fakeWatches.length}`, matches: matches.length, existing: false };
  },
  setPaused: async (id, paused) => void (fakeWatches = fakeWatches.map((w) => (w.id === id ? { ...w, paused } : w))),
  dismiss: async (watchId, billId) =>
    void (fakeWatches = fakeWatches.map((w) => (w.id === watchId ? { ...w, matches: w.matches.filter((m) => m.billId !== billId) } : w))),
  deleteWatch: async (id) => void (fakeWatches = fakeWatches.filter((w) => w.id !== id)),
  savedIds: async () => new Set(SAVED.filter((id) => id !== "us-119-hr-1234")),
  summarize: (async () => ({ text: "A sample summary.", where: "on-device" })) as unknown as Services["summarize"],
  cloud: {
    reason: async () => null,
    hybrid: async () => Promise.reject(new Error("fake cloud summary is not available")),
    consent: localStorageConsent(),
    aiMode: localStorageAiMode(),
  },
};
