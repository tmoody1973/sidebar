import { initializeApp } from "firebase-admin/app";
import { getAppCheck } from "firebase-admin/app-check";
import { getAuth } from "firebase-admin/auth";
import { getFirestore } from "firebase-admin/firestore";
import { onCall } from "firebase-functions/https";
import { onSchedule } from "firebase-functions/scheduler";
import { defineSecret } from "firebase-functions/params";
import type { BillRecord } from "@sidebar/core";
import { lookupBillHandler, createTtlCache } from "./lookupBill";
import { createRateLimiter } from "./rateLimit";
import { mintSignInPassHandler } from "./mintSignInPass";
import { searchRelatedHandler, type Found } from "./searchRelated";
import { issueAppCheckTokenHandler } from "./issueAppCheckToken";
import { realFetchJson, realFetchText } from "./upstream";
import { realFetchBytes, realFetchText as realFetchIndexPage, runNightlyBuild } from "./index/build";
import { createIndexStore, firestoreDocs } from "./index/store";

initializeApp();

const CONGRESS_API_KEY = defineSecret("CONGRESS_API_KEY");
const OPENSTATES_API_KEY = defineSecret("OPENSTATES_API_KEY");

// Fresh (uncached) lookups: 60 per account per hour, and 600 per instance per hour across all accounts.
// With maxInstances 5 that is at most 3,000 lookups x 4 Congress.gov requests = 12,000/hour, under the key's 20,000.
const perAccount = createRateLimiter(60, 3_600_000);
const perInstance = createRateLimiter(600, 3_600_000);

// Wisconsin's session list, shared by every lookup on this instance for a day (it changes once per session).
const wiSessions = createTtlCache<unknown>(24 * 3_600_000);

// One store for the nightly build and for search: the search keeps its in-memory copy of each index per store.
// Server-only collection: no Firestore rule matches billIndex.
const indexStore = createIndexStore(firestoreDocs(getFirestore()));

export const lookupBill = onCall({ secrets: [CONGRESS_API_KEY, OPENSTATES_API_KEY], maxInstances: 5 }, (request) =>
  lookupBillHandler(request.data, request.auth?.uid, {
    keys: { congress: CONGRESS_API_KEY.value(), openStates: OPENSTATES_API_KEY.value() },
    fetchJson: realFetchJson,
    fetchText: realFetchText,
    now: () => new Date(),
    allowFetch: (uid) => perAccount.allow(uid, Date.now()) && perInstance.allow("all", Date.now()),
    wiSessions,
    cache: {
      get: async (billId) => ((await getFirestore().doc(`bills/${billId}`).get()).data() as BillRecord | undefined) ?? null,
      set: async (billId, record) => void (await getFirestore().doc(`bills/${billId}`).set(record)),
    },
  }),
);

export const mintSignInPass = onCall({ maxInstances: 5 }, (request) => mintSignInPassHandler(request.auth?.uid, (uid) => getAuth().createCustomToken(uid)));

// Related-bill searches: each call searches one place with up to 5 phrases, plus up to 3 member lists for Congress, so a lower
// per-account limit than lookups. A search of both places is two calls, so 60 calls an hour is 30 two-place searches.
const searchesPerAccount = createRateLimiter(60, 3_600_000);

// 512 MiB: measured on the real federal index, the heap goes 9 MB empty, 19 MB with the bills, 32 MB with the tokenised form
// (first search 125 ms, later ones 3-7 ms). The rest is headroom for the runtime, both indexes and the hourly re-read's transient copy.
export const searchRelated = onCall({ secrets: [CONGRESS_API_KEY, OPENSTATES_API_KEY], maxInstances: 5, memory: "512MiB" }, (request) =>
  searchRelatedHandler(request.data, request.auth?.uid, {
    keys: { congress: CONGRESS_API_KEY.value(), openStates: OPENSTATES_API_KEY.value() },
    fetchJson: realFetchJson,
    now: () => new Date(),
    indexStore,
    allowFetch: (uid) => searchesPerAccount.allow(uid, Date.now()) && perInstance.allow("all", Date.now()),
    // Server-only collection: no Firestore rule matches it, so clients can neither read nor write it.
    memberCache: {
      get: async (key) => ((await getFirestore().doc(`memberBills/${key}`).get()).data() as { bills: Found[]; fetchedAt: number } | undefined) ?? null,
      set: async (key, value) => void (await getFirestore().doc(`memberBills/${key}`).set(value)),
    },
    searchCache: {
      get: async (key) => ((await getFirestore().doc(`relatedSearch/${key}`).get()).data() as { bills: Found[]; fetchedAt: number } | undefined) ?? null,
      set: async (key, value) => void (await getFirestore().doc(`relatedSearch/${key}`).set(value)),
    },
  }),
);

// App Check for the extension: 20 tokens per account per day, 500 per instance per day (tokens last 1 hour).
const EXTENSION_APP_ID = "1:356799590352:web:025c69b7efe82b073993d5";
const tokensPerAccount = createRateLimiter(20, 86_400_000);
const tokensPerInstance = createRateLimiter(500, 86_400_000);

export const issueAppCheckToken = onCall({ maxInstances: 5 }, (request) =>
  issueAppCheckTokenHandler(request.auth?.uid, {
    appId: EXTENSION_APP_ID,
    createToken: (appId, options) => getAppCheck().createToken(appId, options),
    allow: (uid) => tokensPerAccount.allow(uid, Date.now()) && tokensPerInstance.allow("all", Date.now()),
    now: () => Date.now(),
  }),
);


// Every night: an index of official bill descriptions and subject headings (Congress and Wisconsin), for related-bill search.
// No retries: a failed night leaves the last good index in place, and the next night tries again.
export const buildBillIndex = onSchedule(
  { schedule: "30 4 * * *", timeZone: "America/Chicago", memory: "2GiB", timeoutSeconds: 540, maxInstances: 1, retryCount: 0 },
  () =>
    runNightlyBuild({
      fetchBytes: realFetchBytes,
      fetchText: realFetchIndexPage,
      sleep: (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
      store: indexStore,
      now: () => new Date(),
    }),
);
