import { initializeApp } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";
import { getFirestore } from "firebase-admin/firestore";
import { onCall } from "firebase-functions/https";
import { defineSecret } from "firebase-functions/params";
import type { BillRecord } from "@sidebar/core";
import { lookupBillHandler } from "./lookupBill";
import { mintSignInPassHandler } from "./mintSignInPass";
import { realFetchJson } from "./upstream";

initializeApp();

const CONGRESS_API_KEY = defineSecret("CONGRESS_API_KEY");
const OPENSTATES_API_KEY = defineSecret("OPENSTATES_API_KEY");

export const lookupBill = onCall({ secrets: [CONGRESS_API_KEY, OPENSTATES_API_KEY] }, (request) =>
  lookupBillHandler(request.data, request.auth?.uid, {
    keys: { congress: CONGRESS_API_KEY.value(), openStates: OPENSTATES_API_KEY.value() },
    fetchJson: realFetchJson,
    now: () => new Date(),
    cache: {
      get: async (billId) => ((await getFirestore().doc(`bills/${billId}`).get()).data() as BillRecord | undefined) ?? null,
      set: async (billId, record) => void (await getFirestore().doc(`bills/${billId}`).set(record)),
    },
  }),
);

export const mintSignInPass = onCall((request) => mintSignInPassHandler(request.auth?.uid, (uid) => getAuth().createCustomToken(uid)));
