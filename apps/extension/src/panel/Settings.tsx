import { useEffect, useRef } from "react";
import { Button } from "@heroui/react";
import { ledger } from "../firebase";
import { AiModeControl, applyLedgerRetention, chromeStorageSettings, CloudConsentControl, useDeviceSetting, type AiMode, type CloudConsent } from "@sidebar/ui";
import { SECONDARY_COLOURS } from "./StateCard";

const settingsStore = chromeStorageSettings();

// The reader's AI mode and saved cloud consent (decision 020, option 3). Both null until read, and again when unreadable
// (no cloud is offered while either setting is null).
export function useCloudSettings() {
  // The panel's start is also when the extension's ledger drops rows older than the reader's retention.
  useEffect(() => void applyLedgerRetention(settingsStore, ledger), []);
  const mode = useDeviceSetting(settingsStore, "aiMode");
  const consent = useDeviceSetting(settingsStore, "cloudConsent");
  return { mode: mode.value, modeNote: mode.note, setMode: mode.choose, consent: consent.value, consentNote: consent.note, setConsent: consent.choose };
}

// The Privacy and AI rows of mockups/Settings.dc.html, opened from the panel footer.
// Focus moves to the heading when the card opens, so a keyboard or screen reader user lands in it.
export function SettingsCard({ mode, modeNote, consent, consentNote, onMode, onConsent, onDone }: {
  mode: AiMode | null;
  modeNote?: string;
  consent: CloudConsent | null;
  consentNote?: string;
  onMode: (m: AiMode) => void;
  onConsent: (c: CloudConsent) => void;
  onDone: () => void;
}) {
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => heading.current?.focus(), []);
  return (
    <section aria-labelledby="settings-heading" className="flex flex-col rounded-xl border border-[#E4E7EC] bg-white px-4 pb-4 pt-3.5">
      <h2 id="settings-heading" ref={heading} tabIndex={-1} className="text-base font-semibold leading-snug outline-none">Settings</h2>
      <AiModeControl value={mode} note={modeNote} onChange={onMode} />
      <CloudConsentControl value={consent} note={consentNote} onChange={onConsent} />
      <div className="flex flex-wrap gap-2">
        <Button variant="secondary" className={`min-h-11 flex-1 rounded-lg text-sm font-semibold ${SECONDARY_COLOURS}`} onPress={() => void chrome.tabs.create({ url: chrome.runtime.getURL("settings.html") })}>All settings</Button>
        <Button variant="secondary" className={`min-h-11 flex-1 rounded-lg text-sm font-semibold ${SECONDARY_COLOURS}`} onPress={onDone}>Done</Button>
      </div>
    </section>
  );
}
