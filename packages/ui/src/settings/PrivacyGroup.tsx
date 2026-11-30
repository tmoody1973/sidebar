import { retentionCutoff, type Ledger } from "@sidebar/core";
import { AiModeControl, CloudConsentControl, SettingRow } from "../AiModeControl";
import type { SettingsScope } from "./SettingsPage";
import type { LedgerDays, SettingsStore } from "./store";
import { useDeviceSetting } from "./useDeviceSetting";

const READING_TRAIL = [
  { value: "device", text: "This device only" },
  { value: "sync", text: "Sync to account" },
] as const;

const RETENTION = [
  { value: "7", text: "7 days" },
  { value: "30", text: "30 days" },
  { value: "forever", text: "Until cleared" },
] as const;
type RetentionId = (typeof RETENTION)[number]["value"];

const toDays = (id: RetentionId): LedgerDays => (id === "forever" ? "forever" : id === "7" ? 7 : 30);
const toId = (days: LedgerDays | null): RetentionId | null => (days === null ? null : days === "forever" ? "forever" : days === 7 ? "7" : "30");

// NEW WORDING for the owner to review (plan 2A, D2a): why an option cannot be chosen yet.
const TRAIL_NOTE_WEBSITE = "Kept by the Sidebar extension. This website does not read articles.";
const TRAIL_NOTE_EXTENSION = "Syncing is not built yet.";

// mockups/Settings.dc.html, group "Privacy and AI": AI mode, Cloud consent, Reading trail, Keep privacy ledger for.
export function PrivacyGroup({ settings, scope, ledger }: { settings: SettingsStore; scope: SettingsScope; ledger: Pick<Ledger, "prune"> }) {
  const aiMode = useDeviceSetting(settings, "aiMode");
  const consent = useDeviceSetting(settings, "cloudConsent");
  const trail = useDeviceSetting(settings, "readingTrail");
  const days = useDeviceSetting(settings, "ledgerDays");

  // A shorter retention takes effect at once: rows older than it go now, once the choice is saved. "Until cleared" never prunes.
  const chooseDays = (id: RetentionId) => {
    const next = toDays(id);
    void days.choose(next).then((saved) => {
      const cutoff = saved ? retentionCutoff(next, new Date()) : null;
      if (cutoff === null) return;
      ledger.prune(cutoff).catch((error: unknown) => console.error("Could not apply the privacy ledger retention", error));
    });
  };

  return (
    <section aria-labelledby="privacy-heading" className="flex flex-col rounded-xl border border-[#E4E7EC] bg-white px-6 py-5">
      <h2 id="privacy-heading" className="mb-1 text-[17px] font-semibold">Privacy and AI</h2>
      <AiModeControl value={aiMode.value} note={aiMode.note} onChange={aiMode.choose} />
      <CloudConsentControl value={consent.value} note={consent.note} onChange={consent.choose} />
      <SettingRow
        label="Reading trail"
        help="The list of articles that led you to bills."
        options={READING_TRAIL}
        value={trail.value}
        note={trail.note}
        detail={scope === "website" ? TRAIL_NOTE_WEBSITE : TRAIL_NOTE_EXTENSION}
        disabledValues={scope === "website" ? ["device", "sync"] : ["sync"]}
        onChange={trail.choose}
      />
      <SettingRow label="Keep privacy ledger for" help="How long the log of requests is kept." options={RETENTION} value={toId(days.value)} note={days.note} onChange={chooseDays} />
    </section>
  );
}
