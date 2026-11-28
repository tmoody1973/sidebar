import { initializeApp } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";
import { getFirestore } from "firebase-admin/firestore";
import { onCall } from "firebase-functions/https";
import { defineSecret } from "firebase-functions/params";
import type { BillRecord } from "@sidebar/core";
import { lookupBillHandler } from "./lookupBill";
import { createRateLimiter } from "./rateLimit";
import { mintSignInPassHandler } from "./mintSignInPass";
import { searchRelatedHandler } from "./searchRelated";
import { realFetchJson, realFetchText } from "./upstream";

initializeApp();

const CONGRESS_API_KEY = defineSecret("CONGRESS_API_KEY");
const OPENSTATES_API_KEY = defineSecret("OPENSTATES_API_KEY");

// Fresh (uncached) lookups: 60 per account per hour, and 600 per instance per hour across all accounts.
// With maxInstances 5 that is at most 3,000 lookups x 4 Congress.gov requests = 12,000/hour, under the key's 20,000.
const perAccount = createRateLimiter(60, 3_600_000);
const perInstance = createRateLimiter(600, 3_600_000);

export const lookupBill = onCall({ secrets: [CONGRESS_API_KEY, OPENSTATES_API_KEY], maxInstances: 5 }, (request) =>
  lookupBillHandler(request.data, request.auth?.uid, {
    keys: { congress: CONGRESS_API_KEY.value(), openStates: OPENSTATES_API_KEY.value() },
    fetchJson: realFetchJson,
    fetchText: realFetchText,
    now: () => new Date(),
    allowFetch: (uid) => perAccount.allow(uid, Date.now()) && perInstance.allow("all", Date.now()),
    cache: {
      get: async (billId) => ((await getFirestore().doc(`bills/${billId}`).get()).data() as BillRecord | undefined) ?? null,
      set: async (billId, record) => void (await getFirestore().doc(`bills/${billId}`).set(record)),
    },
  }),
);

export const mintSignInPass = onCall({ maxInstances: 5 }, (request) => mintSignInPassHandler(request.auth?.uid, (uid) => getAuth().createCustomToken(uid)));

// Related-bill searches: each makes up to 4 upstream requests, so a lower per-account limit than lookups.
const searchesPerAccount = createRateLimiter(30, 3_600_000);

export const searchRelated = onCall({ secrets: [CONGRESS_API_KEY, OPENSTATES_API_KEY], maxInstances: 5 }, (request) =>
  searchRelatedHandler(request.data, request.auth?.uid, {
    keys: { congress: CONGRESS_API_KEY.value(), openStates: OPENSTATES_API_KEY.value() },
    fetchJson: realFetchJson,
    now: () => new Date(),
    allowFetch: (uid) => searchesPerAccount.allow(uid, Date.now()) && perInstance.allow("all", Date.now()),
  }),
);
