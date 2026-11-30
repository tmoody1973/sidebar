import type { Ledger } from "@sidebar/core";
import type { DocketEntry } from "../docket/data";
import type { DeleteResult } from "./account";
import type { SettingsStore } from "./store";

const RECENT_LOGIN = "auth/requires-recent-login";
const isStale = (error: unknown) => (error as { code?: string } | null)?.code === RECENT_LOGIN;

// Delete everything, in an order that never leaves the reader worse off than the sentence they are shown:
//   1. offline: stop, nothing touched.
//   2. this account's Firestore data: every saved bill (each writes its own ledger row), then every topic watch with its listed bills
//      (both lists are read before anything is deleted, so a list that cannot be read touches nothing), then one ledger row for the deletion request,
//      then the user document. Any rejection: stop as "failed", nothing on this computer touched.
//   3. this copy's settings and ledger are cleared (the deletion request's own row, written just before step 2's last
//      request as rule 5 asks, goes with the rest: the reader asked for the ledger to go).
//   4. the sign-in account itself. A stale sign-in (auth/requires-recent-login) is handled once: see below. The data is already gone by then.
export async function deleteEverything(d: {
  online: boolean;
  loadEntries(): Promise<DocketEntry[]>;
  removeBill(billId: string): Promise<void>;
  /** Topic watches: their IDs, and the deletion of one with all its listed bills. Absent where watches are not kept. */
  loadWatchIds?: () => Promise<string[]>;
  deleteWatch?: (id: string) => Promise<void>;
  deleteUserDoc(): Promise<void>;
  deleteAccount(): Promise<void>;
  /** Google accounts only: asks Google to confirm the reader (a popup). Absent for anonymous accounts, which cannot sign in again. */
  reauthenticate?: () => Promise<void>;
  ledger: Pick<Ledger, "append" | "clear">;
  settings: SettingsStore;
}): Promise<DeleteResult> {
  if (!d.online) return { kind: "offline" };
  let removed = 0;
  try {
    const entries = await d.loadEntries();
    const watchIds = (await d.loadWatchIds?.()) ?? [];
    for (const entry of entries) {
      await d.removeBill(entry.billId);
      removed += 1;
    }
    for (const id of watchIds) {
      await d.deleteWatch?.(id);
      removed += 1;
    }
    await d.ledger.append({ task: "Delete your account", where: "account", door: "none", sent: "Account deletion request" });
    await d.deleteUserDoc();
  } catch (error) {
    console.error("Could not delete this account's saved data", error);
    return { kind: "failed", stage: removed > 0 ? "partial" : "none" };
  }
  try {
    await d.settings.clear();
    await d.ledger.clear();
  } catch (error) {
    console.error("Could not clear this computer's Sidebar data", error);
    return { kind: "failed", stage: "local" };
  }
  try {
    await d.deleteAccount();
    return { kind: "done" };
  } catch (error) {
    if (!isStale(error)) {
      console.error("Could not delete the account", error);
      return { kind: "failed", stage: "account" };
    }
    // The sign-in is too old. A Google account is asked to confirm and gets exactly one more try; an anonymous account
    // cannot confirm anything, and what remains of it is empty.
    if (!d.reauthenticate) return { kind: "anonymous-left" };
    try {
      await d.reauthenticate();
    } catch (reauthError) {
      console.error("Google did not confirm the reader", reauthError);
      return { kind: "relogin" };
    }
    try {
      await d.deleteAccount();
      return { kind: "done" };
    } catch (retryError) {
      console.error("Could not delete the account after confirming", retryError);
      return { kind: "failed", stage: "account" };
    }
  }
}
