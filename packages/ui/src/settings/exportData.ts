import type { Ledger } from "@sidebar/core";
import type { DocketEntry } from "../docket/data";
import { SETTING_KEYS, type SettingsStore } from "./store";

// The reader's own data as one JSON file: this copy's settings (personal context included: the file is saved on this
// computer and goes nowhere), the saved docket and the privacy ledger. Nothing is sent. Reading the docket goes through
// the caller's loader, which writes its ledger row like every other Firestore request. A docket that cannot be read fails
// the whole export, so a file that looks complete never is.
export async function exportData(d: {
  settings: SettingsStore;
  ledger: Pick<Ledger, "list">;
  loadEntries(): Promise<DocketEntry[]>;
  now: Date;
}): Promise<string> {
  const values = await Promise.all(SETTING_KEYS.map(async (key) => [key, await d.settings.get(key)] as const));
  const docket = await d.loadEntries();
  const privacyLedger = await d.ledger.list();
  return JSON.stringify({ exportedAt: d.now.toISOString(), settings: Object.fromEntries(values), docket, privacyLedger }, null, 2);
}
