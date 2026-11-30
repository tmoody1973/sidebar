// Export and delete for the extension's copy of Sidebar. The order and every outcome live in @sidebar/ui; this only wires them
// to the extension's Firebase handles and its chrome.storage settings. The extension has no Google sign-in of its own.
import { deleteUser } from "firebase/auth";
import { deleteDoc, doc } from "firebase/firestore";
import { chromeStorageSettings, deleteEverything, deleteWatch, exportData, listDocket, listWatchIds, listWatches, removeBill, type DeleteResult } from "@sidebar/ui";
import { auth, db, ensureSignedIn, ledger } from "./firebase";

const settings = chromeStorageSettings();
const loadEntries = async () => listDocket(db, await ensureSignedIn(), ledger);
const loadWatches = async () => listWatches(db, await ensureSignedIn(), ledger);

export const exportMyData = (): Promise<string> => exportData({ settings, ledger, loadEntries, loadWatches, now: new Date() });

export const deleteMyData = (): Promise<DeleteResult> =>
  deleteEverything({
    online: navigator.onLine,
    loadEntries,
    loadWatchIds: async () => listWatchIds(db, await ensureSignedIn(), ledger),
    deleteWatch: async (id) => deleteWatch(db, await ensureSignedIn(), id, ledger),
    removeBill: async (billId) => removeBill(db, await ensureSignedIn(), billId, ledger),
    deleteUserDoc: async () => deleteDoc(doc(db, "users", await ensureSignedIn())),
    deleteAccount: async () => {
      if (auth.currentUser) await deleteUser(auth.currentUser);
    },
    ledger,
    settings,
  });
