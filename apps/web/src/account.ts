// Export and delete for the website's copy of Sidebar. The order and every outcome live in @sidebar/ui; this only wires them
// to this website's Firebase handles and its localStorage settings.
import { deleteUser, GoogleAuthProvider, reauthenticateWithPopup } from "firebase/auth";
import { deleteDoc, doc } from "firebase/firestore";
import { deleteEverything, deleteWatch, exportData, listDocket, listWatchIds, listWatches, localStorageSettings, removeBill, type DeleteResult } from "@sidebar/ui";
import { auth, db, ensureSignedIn, ledger } from "./firebase";

const settings = localStorageSettings();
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
    // deleteUser needs a recent sign-in: auth/requires-recent-login is reported to the reader as "sign in again".
    deleteAccount: async () => {
      if (auth.currentUser) await deleteUser(auth.currentUser);
    },
    // A Google account whose sign-in is too old confirms with Google (a popup) and deleteUser is tried once more.
    // An anonymous account has nothing to confirm with, so it gets no reauthenticate.
    reauthenticate: auth.currentUser?.providerData.some((p) => p.providerId === "google.com")
      ? async () => {
          if (!auth.currentUser) throw new Error("Not signed in");
          await ledger.append({ task: "Confirm your Google account", where: "account", door: "none", sent: "Google confirmation request" });
          await reauthenticateWithPopup(auth.currentUser, new GoogleAuthProvider());
        }
      : undefined,
    ledger,
    settings,
  });
