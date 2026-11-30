import type { Ledger } from "@sidebar/core";
import type { DocketEntry } from "../docket/data";
import type { DeleteResult } from "./account";
import type { SettingsStore } from "./store";

const RECENT_LOGIN = "auth/requires-recent-login";

// Delete everything, in an order that never leaves the reader worse off than the sentence they are shown:
//   1. offline: stop, nothing touched.
//   2. this account's Firestore data: every saved bill (each writes its own ledger row), then one ledger row for the deletion request,
//      then the user document. Any rejection: stop as "failed", nothing on this computer touched.
//   3. this copy's settings and ledger are cleared (the deletion request's own row, written just before step 2's last
//      request as rule 5 asks, goes with the rest: the reader asked for the ledger to go).
//   4. the sign-in account itself. A stale sign-in (auth/requires-recent-login) is "relogin": the data is already gone.
export async function deleteEverything(d: {
  online: boolean;
  loadEntries(): Promise<DocketEntry[]>;
  removeBill(billId: string): Promise<void>;
  deleteUserDoc(): Promise<void>;
  deleteAccount(): Promise<void>;
  ledger: Pick<Ledger, "append" | "clear">;
  settings: SettingsStore;
}): Promise<DeleteResult> {
  if (!d.online) return { kind: "offline" };
  let removed = 0;
  try {
    for (const entry of await d.loadEntries()) {
      await d.removeBill(entry.billId);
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
    if ((error as { code?: string } | null)?.code === RECENT_LOGIN) return { kind: "relogin" };
    console.error("Could not delete the account", error);
    return { kind: "failed", stage: "account" };
  }
}
