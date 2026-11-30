// Firebase setup for the extension. These values identify the project; they are not secrets
// (access is controlled by Auth, Firestore rules and App Check). Data API keys live only in Functions.

import { DEFAULT_AI_CONFIG, initAi, type AiConfig } from "@sidebar/ai";
import { chromeStorageStore, createLedger, displayNumber, lookupSent, ordinal, parseBillId, searchSent, searchSources, timed, type BillRecord } from "@sidebar/core";
import { initializeApp } from "firebase/app";
import { CustomProvider, initializeAppCheck } from "firebase/app-check";
import { getAuth, signInAnonymously } from "firebase/auth/web-extension";
import { getFirestore } from "firebase/firestore";
import { getFunctions, httpsCallable } from "firebase/functions";
import { fetchAndActivate, getRemoteConfig, getValue } from "firebase/remote-config";
import { chromeStorageAiMode, createWatchSent, type CreateWatchInput, type CreateWatchResult } from "@sidebar/ui";
import { fetchAppCheckToken, refreshIdToken } from "./appCheckToken";

const firebaseConfig = {
  apiKey: "AIzaSyBVKfko0Aekx8y031MqrkytiiesB9JTLW0",
  authDomain: "gen-lang-client-0217307669.firebaseapp.com",
  projectId: "gen-lang-client-0217307669",
  storageBucket: "gen-lang-client-0217307669.firebasestorage.app",
  messagingSenderId: "356799590352",
  appId: "1:356799590352:web:025c69b7efe82b073993d5",
};

export const app = initializeApp(firebaseConfig);

// App Check (enforced by Google for AI Logic): tokens come from our issueAppCheckToken function, because
// reCAPTCHA cannot load in an extension page. The provider must not make Auth SDK network calls (see
// refreshIdToken). No background refresh, but Firestore and callable requests also
// ask for a token, so the first Sidebar request each hour fetches one (logged in the privacy ledger).
initializeAppCheck(app, {
  provider: new CustomProvider({
    getToken: () =>
      timed("App Check token", () => fetchAppCheckToken(
        async () => {
          // No await on authStateReady(): Auth's start-up reloads the saved user, which asks App Check too.
          // A null user (no account yet, or Auth still starting) fails at once; lookups sign in before asking.
          return refreshIdToken(auth.currentUser, firebaseConfig.apiKey, fetch, async () => {
            await ledger.append({ task: "Refresh your sign-in", where: "account", door: "none", sent: "Your anonymous sign-in refresh token, to Google's sign-in service" });
          });
        },
        fetch,
        async () => {
          await ledger.append({ task: "Get an App Check token", where: "account", door: "none", sent: "Your anonymous sign-in token, to Sidebar's server (proves requests come from this extension)" });
        },
      )),
  }),
  isTokenAutoRefreshEnabled: false,
});
export const auth = getAuth(app);
export const ledger = createLedger(chromeStorageStore());
const aiMode = chromeStorageAiMode();
export const db = getFirestore(app);
const functions = getFunctions(app);
const remoteConfig = getRemoteConfig(app);

const RC_KEYS = {
  promptCheckCandidate: "prompt_check_candidate",
  promptTitleFit: "prompt_title_fit",
  promptSummaryCard: "prompt_summary_card",
  promptSummaryPage: "prompt_summary_page",
  promptSummaryLanguage: "prompt_summary_language",
  promptFindIssues: "prompt_find_issues",
  promptJudgeRelated: "prompt_judge_related",
  summaryCharCutoff: "summary_char_cutoff",
  cloudModelName: "cloud_model_name",
  cloudReadModelName: "cloud_read_model_name",
} as const satisfies Record<keyof AiConfig, string>;

async function loadConfig(): Promise<AiConfig> {
  remoteConfig.settings.minimumFetchIntervalMillis = 3_600_000;
  remoteConfig.settings.fetchTimeoutMillis = 5_000; // offline must not stall the panel
  remoteConfig.defaultConfig = Object.fromEntries(Object.entries(RC_KEYS).map(([k, rc]) => [rc, DEFAULT_AI_CONFIG[k as keyof AiConfig]]));
  try {
    await fetchAndActivate(remoteConfig);
    await ledger.append({ task: "Load app settings", where: "account", door: "none", sent: "Request for app settings" });
  } catch {
    // Defaults keep the app working when settings cannot be fetched.
  }
  const s = (k: keyof AiConfig) => getValue(remoteConfig, RC_KEYS[k]).asString();
  const cutoff = getValue(remoteConfig, RC_KEYS.summaryCharCutoff).asNumber();
  return {
    promptCheckCandidate: s("promptCheckCandidate"),
    promptTitleFit: s("promptTitleFit"),
    promptSummaryCard: s("promptSummaryCard"),
    promptSummaryPage: s("promptSummaryPage"),
    promptSummaryLanguage: s("promptSummaryLanguage"),
    promptFindIssues: s("promptFindIssues"),
    promptJudgeRelated: s("promptJudgeRelated"),
    summaryCharCutoff: cutoff > 0 ? cutoff : DEFAULT_AI_CONFIG.summaryCharCutoff,
    cloudModelName: s("cloudModelName"),
    cloudReadModelName: s("cloudReadModelName"),
  };
}

export async function ensureSignedIn(): Promise<string> {
  await auth.authStateReady();
  if (auth.currentUser) return auth.currentUser.uid;
  const { user } = await signInAnonymously(auth);
  await ledger.append({ task: "Create your account", where: "account", door: "none", sent: "Account sign-in request" });
  return user.uid;
}

// Sets up the on-device AI. Needs no network: settings fall back to built-in defaults, and sign-in
// happens only when a lookup needs it. A failed start is not remembered, so the next click retries.
let ready: Promise<void> | null = null;
export function startFirebase(): Promise<void> {
  ready ??= (async () => {
    initAi({ app, ledger, config: await loadConfig(), cloudAllowed: async () => (await aiMode.get()) === "device-first" });
  })().catch((error: unknown) => {
    ready = null;
    throw error;
  });
  return ready;
}

const lookupBillCallable = httpsCallable<{ billId: string }, BillRecord>(functions, "lookupBill");
type RelatedCandidate = { billId: string; title: string; sponsorId: string | null; matched: string[]; subjects?: string[]; line?: string | null };
type RelatedAnswer = RelatedCandidate[] | { source: "index" | "live"; bills: RelatedCandidate[] };
type SearchRequest = { jurisdiction: "us" | "wi"; keywords: string[]; memberIds: string[]; withSource: true; policyAreas?: string[] };
const searchRelatedCallable = httpsCallable<SearchRequest, RelatedAnswer>(functions, "searchRelated");
const mintSignInPassCallable = httpsCallable<Record<string, never>, { token: string }>(functions, "mintSignInPass");

export const WEB_URL = "https://sidebar-law.web.app";

// Opens the website signed in as this same account, using a one-hour pass carried in the URL fragment.
export async function openOnTheWeb(): Promise<void> {
  await ensureSignedIn();
  await ledger.append({ task: "Open your docket on the web", where: "account", door: "none", sent: "Account sign-in request" });
  const { token } = (await mintSignInPassCallable({})).data;
  await chrome.tabs.create({ url: `${WEB_URL}/#pass=${encodeURIComponent(token)}` });
}

export async function lookupBill(billId: string): Promise<BillRecord> {
  await ensureSignedIn(); // the function refuses callers who are not signed in
  const parts = parseBillId(billId);
  if (!parts) throw new Error(`Not a valid bill ID: ${billId}`);
  const label = parts.jurisdiction === "us" ? `${displayNumber(parts)}, ${ordinal(parts.congressOrSession)} Congress` : `${displayNumber(parts)}, Wisconsin ${parts.congressOrSession}`;
  const source = parts.jurisdiction === "us" ? "Congress.gov" : "Open States";
  await timed(`ledger: lookup ${billId}`, () => ledger.append({ task: "Fetch official record", where: "lookup", door: "none", sent: lookupSent(label, source) }));
  return (await timed(`server: lookup ${billId}`, () => lookupBillCallable({ billId }))).data;
}

// Stories with no bill number: only search words chosen on the device, member IDs and official policy areas are sent.
// chosenBy: who picked the words, for the ledger row only; it is not sent to the server.
// The row is written BEFORE the request, with the live wording (the worst case: the words may go on to the official
// sites). Only an answer whose response-level source is "index" corrects it to the index wording. A live answer, a bare
// array, an unknown source or a failed call leave it as written. If the correction itself fails the row overstates, which
// is the safe direction; it never fails the search or hides the answer.
export async function searchRelated({ chosenBy, ...input }: SearchRequest & { chosenBy?: "device" | "cloud" }): Promise<RelatedAnswer> {
  await ensureSignedIn();
  const row = await ledger.append({
    task: "Search for related bills", where: "lookup", door: "none",
    sent: searchSent(input.keywords, input.memberIds, searchSources(input.jurisdiction, "live"), chosenBy, input.policyAreas),
  });
  const answer = (await timed(`server: search related (${input.jurisdiction})`, () => searchRelatedCallable(input))).data;
  if (!Array.isArray(answer) && answer?.source === "index") {
    try {
      await ledger.amend(row.id, { sent: searchSent(input.keywords, input.memberIds, searchSources(input.jurisdiction, "index"), chosenBy, input.policyAreas) });
    } catch (error) {
      console.error("Search row could not be corrected to the index wording; it keeps the live wording", error);
    }
  }
  return answer;
}

const createWatchCallable = httpsCallable<CreateWatchInput, CreateWatchResult>(functions, "createWatch");

// Saving a watch is the reader's opt-in: the words they chose are kept in the account and checked every night.
// The ledger row comes first (rule 5). Only the chosen words and the place go; never the story they came from.
export async function createWatch(input: CreateWatchInput, chosenBy: "device" | "cloud" = "device"): Promise<CreateWatchResult> {
  await ensureSignedIn();
  await ledger.append({ task: "Create topic watch", where: "account", door: "none", sent: createWatchSent(input.keywords, input.where, input.from, chosenBy) });
  return (await createWatchCallable(input)).data;
}
