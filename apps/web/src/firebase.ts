// Firebase setup for the website. These values identify the project; they are not secrets.

import { initAi } from "@sidebar/ai";
import { createLedger, localStorageStore, type BillRecord, displayNumber, lookupSent, ordinal, parseBillId } from "@sidebar/core";
import { createWatchSent, localStorageAiMode, type CreateWatchInput, type CreateWatchResult } from "@sidebar/ui";
import { initializeApp } from "firebase/app";
import { initializeAppCheck, ReCaptchaEnterpriseProvider } from "firebase/app-check";
import { getAuth, signInAnonymously, signInWithCustomToken } from "firebase/auth";
import { getFirestore } from "firebase/firestore";
import { getFunctions, httpsCallable } from "firebase/functions";

const firebaseConfig = {
  apiKey: "AIzaSyBVKfko0Aekx8y031MqrkytiiesB9JTLW0",
  authDomain: "gen-lang-client-0217307669.firebaseapp.com",
  projectId: "gen-lang-client-0217307669",
  storageBucket: "gen-lang-client-0217307669.firebasestorage.app",
  messagingSenderId: "356799590352",
  appId: "1:356799590352:web:d0465626b0ca2a503993d5",
};
const RECAPTCHA_SITE_KEY = "6LeZWDcuAAAAABlwI4vMLIRs4FLoeTVjwh9JoKWL";

export const app = initializeApp(firebaseConfig);

// Local development uses an App Check debug token from a gitignored .env.local (never committed).
if (import.meta.env.DEV) {
  (self as unknown as { FIREBASE_APPCHECK_DEBUG_TOKEN: string | boolean }).FIREBASE_APPCHECK_DEBUG_TOKEN =
    (import.meta.env.VITE_APPCHECK_DEBUG_TOKEN as string | undefined) ?? true;
}
initializeAppCheck(app, { provider: new ReCaptchaEnterpriseProvider(RECAPTCHA_SITE_KEY), isTokenAutoRefreshEnabled: true });

export const auth = getAuth(app);
export const db = getFirestore(app);
export const ledger = createLedger(localStorageStore());
const functions = getFunctions(app);
const aiMode = localStorageAiMode();
initAi({ app, ledger, cloudAllowed: async () => (await aiMode.get()) === "device-first" });

export async function ensureSignedIn(): Promise<string> {
  await auth.authStateReady();
  if (auth.currentUser) return auth.currentUser.uid;
  const { user } = await signInAnonymously(auth);
  await ledger.append({ task: "Create your account", where: "account", door: "none", sent: "Account sign-in request" });
  return user.uid;
}

export async function signInWithPass(token: string): Promise<void> {
  await ledger.append({ task: "Sign in from the extension", where: "account", door: "none", sent: "Account sign-in request" });
  await signInWithCustomToken(auth, token);
}

const lookupBillCallable = httpsCallable<{ billId: string }, BillRecord>(functions, "lookupBill");

export async function lookupBill(billId: string): Promise<BillRecord> {
  await ensureSignedIn();
  const parts = parseBillId(billId);
  if (!parts) throw new Error(`Not a valid bill ID: ${billId}`);
  const label = parts.jurisdiction === "us" ? `${displayNumber(parts)}, ${ordinal(parts.congressOrSession)} Congress` : `${displayNumber(parts)}, Wisconsin ${parts.congressOrSession}`;
  const source = parts.jurisdiction === "us" ? "Congress.gov" : "Open States";
  await ledger.append({ task: "Fetch official record", where: "lookup", door: "none", sent: lookupSent(label, source) });
  return (await lookupBillCallable({ billId })).data;
}

const createWatchCallable = httpsCallable<CreateWatchInput, CreateWatchResult>(functions, "createWatch");

// Saving a watch is the reader's opt-in: the words they chose are kept in the account and checked every night.
export async function createWatch(input: CreateWatchInput, chosenBy: "device" | "cloud" = "device"): Promise<CreateWatchResult> {
  await ensureSignedIn();
  await ledger.append({ task: "Create topic watch", where: "account", door: "none", sent: createWatchSent(input.keywords, input.where, input.from, chosenBy) });
  return (await createWatchCallable(input)).data;
}
