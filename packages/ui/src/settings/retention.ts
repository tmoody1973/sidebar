import { retentionCutoff, type Ledger } from "@sidebar/core";
import type { SettingsStore } from "./store";

// Drops ledger rows older than the reader's "Keep privacy ledger for" choice. "Until cleared" prunes nothing, and a
// setting that cannot be read prunes nothing either (never delete on doubt). Returns how many rows went.
export async function applyLedgerRetention(settings: SettingsStore, ledger: Pick<Ledger, "prune">, now: Date = new Date()): Promise<number> {
  try {
    const cutoff = retentionCutoff(await settings.get("ledgerDays"), now);
    return cutoff === null ? 0 : await ledger.prune(cutoff);
  } catch (error) {
    console.error("Could not apply the privacy ledger retention", error);
    return 0;
  }
}
