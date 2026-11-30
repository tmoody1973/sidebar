// The website's only door to Firebase. Pages get this object, so end-to-end tests can swap in fakes (see e2e/fakeServices.ts).
import { GoogleAuthProvider, linkWithPopup, onAuthStateChanged, signInWithCredential, signOut } from "firebase/auth";
import { cloudReason, getModelStatus, prepareModel, summarizeOfficial, summarizeOfficialHybrid, type ModelStatus } from "@sidebar/ai";
import type { BillRecord, Ledger } from "@sidebar/core";
import {
  copyEntry,
  deleteWatch,
  dismissMatch,
  listDocket,
  listWatches,
  localStorageAiMode,
  localStorageConsent,
  localStorageSettings,
  markSeen,
  removeBill,
  saveBill,
  setPaused,
  type CloudOption,
  type CreateWatchInput,
  type CreateWatchResult,
  type DeleteResult,
  type DocketEntry,
  type SettingsStore,
  type Watch,
} from "@sidebar/ui";
import { deleteMyData, exportMyData } from "./account";
import { SIGNED_OUT, SIGNED_OUT_NO_SESSION, SIGN_OUT_FAILED } from "./signOutMessages";
import { consumePass, hasGoogle, linkGoogleMessage, moveIntoGoogleAccount } from "./auth";
import { auth, createWatch, db, ensureSignedIn, ledger, lookupBill, signInWithPass } from "./firebase";

export { SIGNED_OUT, SIGNED_OUT_NO_SESSION, SIGN_OUT_FAILED };


export interface WebUser {
  email: string | null;
  hasGoogle: boolean;
}

export interface Services {
  ledger: Ledger;
  ready(): Promise<{ message: string | null }>;
  watchUser(cb: (u: WebUser | null) => void): () => void;
  signInWithGoogle(): Promise<{ message: string | null; docketChanged: boolean }>;
  signOut(): Promise<{ message: string; docketChanged: boolean }>;
  loadEntries(): Promise<DocketEntry[]>;
  lookupBill(billId: string): Promise<BillRecord>;
  addBill(record: BillRecord): Promise<void>;
  removeBill(billId: string): Promise<void>;
  markSeen(record: BillRecord): Promise<void>;
  loadWatches(): Promise<Watch[]>;
  createWatch(input: CreateWatchInput): Promise<CreateWatchResult>;
  setPaused(id: string, paused: boolean): Promise<void>;
  dismiss(watchId: string, billId: string): Promise<void>;
  deleteWatch(id: string): Promise<void>;
  /** Bill IDs already in the docket. */
  savedIds(): Promise<Set<string>>;
  modelStatus(): Promise<ModelStatus>;
  summarize: typeof summarizeOfficial;
  cloud: CloudOption;
  // Device settings of this website (localStorage), model setup, and the account card's two actions (account.ts).
  settings: SettingsStore;
  prepareModel: typeof prepareModel;
  exportData(): Promise<string>;
  deleteEverything(): Promise<DeleteResult>;
}

// Hybrid step: on browsers without Gemini Nano (or summaries too long for it), the public official summary
// may go to the cloud after the reader's consent. App Check (reCAPTCHA Enterprise) is set up in ./firebase.
const cloud: CloudOption = {
  reason: async (textLength) => cloudReason({ textLength, modelStatus: await getModelStatus() }),
  hybrid: summarizeOfficialHybrid,
  consent: localStorageConsent(),
  aiMode: localStorageAiMode(),
};

// Google is already attached to another Sidebar account: sign in to it and bring this browser's bills along.
async function signInToExistingGoogle(error: unknown): Promise<{ message: string; docketChanged: boolean }> {
  const credential = GoogleAuthProvider.credentialFromError(error as Parameters<typeof GoogleAuthProvider.credentialFromError>[0]);
  const tempUid = await ensureSignedIn();
  const result = await moveIntoGoogleAccount({
    listTemp: async () => listDocket(db, tempUid, ledger),
    signIn: async () => {
      if (!credential) throw new Error("No Google credential in the error");
      await ledger.append({ task: "Sign in with Google", where: "account", door: "none", sent: "Google sign-in request (existing account)" });
      return (await signInWithCredential(auth, credential)).user.uid;
    },
    listGoogle: (uid) => listDocket(db, uid, ledger),
    copy: (uid, entry) => copyEntry(db, uid, entry, ledger),
    listTempWatches: async () => (await listWatches(db, tempUid, ledger)).map(({ keywords, where, from }) => ({ keywords, where, from })),
    recreateWatch: (watch) => createWatch(watch),
  });
  return { message: result.message, docketChanged: result.ok };
}

export const services: Services = {
  ledger,
  async ready() {
    const pass = await consumePass(location, (url) => history.replaceState(null, "", url), signInWithPass);
    await ensureSignedIn();
    return { message: !pass.ok ? pass.message : null };
  },
  watchUser: (cb) => onAuthStateChanged(auth, (u) => cb(u ? { email: u.email, hasGoogle: hasGoogle(u) } : null)),
  async signInWithGoogle() {
    if (!auth.currentUser) return { message: null, docketChanged: false };
    try {
      await ledger.append({ task: "Sign in with Google", where: "account", door: "none", sent: "Google sign-in request" });
      await linkWithPopup(auth.currentUser, new GoogleAuthProvider());
      return { message: "Signed in with Google. Your docket now follows your Google account.", docketChanged: false };
    } catch (error) {
      if ((error as { code?: string })?.code === "auth/credential-already-in-use") return signInToExistingGoogle(error);
      return { message: linkGoogleMessage(error), docketChanged: false };
    }
  },
  async signOut() {
    try {
      // Written like the sign-in rows: one "account" row for the request Sidebar's code starts.
      await ledger.append({ task: "Sign out", where: "account", door: "none", sent: "Sign-out request" });
      await signOut(auth);
    } catch (error) {
      console.error("Sign-out failed", error);
      return { message: SIGN_OUT_FAILED, docketChanged: false };
    }
    // Signed out: the docket must reload either way, so Google's bills never stay on screen.
    try {
      await ensureSignedIn(); // a fresh anonymous session, as for a new visitor; the docket reloads empty
      return { message: SIGNED_OUT, docketChanged: true };
    } catch (error) {
      console.error("Could not start a new session after signing out", error);
      return { message: SIGNED_OUT_NO_SESSION, docketChanged: true };
    }
  },
  loadEntries: async () => listDocket(db, await ensureSignedIn(), ledger),
  lookupBill,
  addBill: async (record) => saveBill(db, await ensureSignedIn(), record, ledger),
  removeBill: async (billId) => removeBill(db, await ensureSignedIn(), billId, ledger),
  async markSeen(record) {
    // Opening a saved bill clears it from the "changed" strip. Not saved: the update is refused, which is fine.
    try {
      await markSeen(db, await ensureSignedIn(), record);
    } catch {
      // Not in the docket.
    }
  },
  loadWatches: async () => listWatches(db, await ensureSignedIn(), ledger),
  createWatch,
  setPaused: async (id, paused) => setPaused(db, await ensureSignedIn(), id, paused, ledger),
  dismiss: async (watchId, billId) => dismissMatch(db, await ensureSignedIn(), watchId, billId, ledger),
  deleteWatch: async (id) => deleteWatch(db, await ensureSignedIn(), id, ledger),
  savedIds: async () => new Set((await listDocket(db, await ensureSignedIn(), ledger)).map((e) => e.billId)),
  modelStatus: getModelStatus,
  summarize: summarizeOfficial,
  cloud,
  settings: localStorageSettings(),
  prepareModel,
  exportData: exportMyData,
  deleteEverything: deleteMyData,
};
