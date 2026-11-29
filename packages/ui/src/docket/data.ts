// The docket in Firestore: users/{uid}/docket/{billId}. Exactly four fields (enforced again by the rules).

import { lastSeenOf, type BillRecord, type Ledger, type LastSeen } from "@sidebar/core";
import { collection, deleteDoc, doc, getDocs, serverTimestamp, setDoc, updateDoc, type Firestore } from "firebase/firestore";

export interface DocketEntry extends LastSeen {
  billId: string;
}

const path = (uid: string, billId?: string) => (billId ? `users/${uid}/docket/${billId}` : `users/${uid}/docket`);

export async function saveBill(db: Firestore, uid: string, r: BillRecord, ledger: Ledger): Promise<void> {
  await ledger.append({ task: "Save to docket", where: "account", door: "none", sent: `Bill ID: ${r.billId}` });
  await setDoc(doc(db, path(uid, r.billId)), { billId: r.billId, savedAt: serverTimestamp(), ...lastSeenOf(r) });
}

// Copies one saved bill into another account's docket (used when a reader signs in to an existing Google account).
// Only the bill ID is new information to that account; the two last-seen fields are public record text.
export async function copyEntry(db: Firestore, uid: string, entry: DocketEntry, ledger: Ledger): Promise<void> {
  await ledger.append({ task: "Save to docket", where: "account", door: "none", sent: `Bill ID: ${entry.billId}` });
  await setDoc(doc(db, path(uid, entry.billId)), {
    billId: entry.billId,
    savedAt: serverTimestamp(),
    lastSeenActionDate: entry.lastSeenActionDate,
    lastSeenActionText: entry.lastSeenActionText,
  });
}

export async function removeBill(db: Firestore, uid: string, billId: string, ledger: Ledger): Promise<void> {
  await ledger.append({ task: "Remove from docket", where: "account", door: "none", sent: `Bill ID: ${billId}` });
  await deleteDoc(doc(db, path(uid, billId)));
}

export async function markSeen(db: Firestore, uid: string, r: BillRecord): Promise<void> {
  await updateDoc(doc(db, path(uid, r.billId)), { ...lastSeenOf(r) });
}

export async function listDocket(db: Firestore, uid: string, ledger: Ledger): Promise<DocketEntry[]> {
  await ledger.append({ task: "Load your docket", where: "account", door: "none", sent: "Request for your saved bill list" });
  const snapshot = await getDocs(collection(db, path(uid)));
  return snapshot.docs.map((d) => {
    const data = d.data() as Partial<DocketEntry>;
    return { billId: d.id, lastSeenActionDate: data.lastSeenActionDate ?? null, lastSeenActionText: data.lastSeenActionText ?? null };
  });
}
