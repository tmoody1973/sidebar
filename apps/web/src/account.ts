// Export and delete for the website's copy of Sidebar. The order and every outcome live in @sidebar/ui; this only wires them
// to this website's Firebase handles and its localStorage settings.
import { deleteUser } from "firebase/auth";
import { deleteDoc, doc } from "firebase/firestore";
import { deleteEverything, exportData, listDocket, localStorageSettings, removeBill, type DeleteResult } from "@sidebar/ui";
import { auth, db, ensureSignedIn, ledger } from "./firebase";

const settings = localStorageSettings();
const loadEntries = async () => listDocket(db, await ensureSignedIn(), ledger);

export const exportMyData = (): Promise<string> => exportData({ settings, ledger, loadEntries, now: new Date() });

export const deleteMyData = (): Promise<DeleteResult> =>
  deleteEverything({
    online: navigator.onLine,
    loadEntries,
    removeBill: async (billId) => removeBill(db, await ensureSignedIn(), billId, ledger),
    deleteUserDoc: async () => deleteDoc(doc(db, "users", await ensureSignedIn())),
    // deleteUser needs a recent sign-in: auth/requires-recent-login is reported to the reader as "sign in again".
    deleteAccount: async () => {
      if (auth.currentUser) await deleteUser(auth.currentUser);
    },
    ledger,
    settings,
  });
