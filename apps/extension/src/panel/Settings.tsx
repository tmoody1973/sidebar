import { useCallback, useEffect, useRef, useState } from "react";
import { Button } from "@heroui/react";
import { AiModeControl, chromeStorageAiMode, chromeStorageConsent, type AiMode } from "@sidebar/ui";
import { SECONDARY_COLOURS } from "./StateCard";

const aiModeStore = chromeStorageAiMode();
const consentStore = chromeStorageConsent();

// The reader's AI mode and saved cloud consent, read when the panel starts, after the settings card writes,
// and whenever another Sidebar page changes either one. `mode` is null until read: the cloud is not offered until then.
// The panel shows only a mode that is in the store: a choice is shown once saved, and a failed save leaves the stored one.
export function useCloudSettings() {
  const [mode, setModeState] = useState<AiMode | null>(null);
  const [consentNever, setConsentNever] = useState(false);
  const [saveFailed, setSaveFailed] = useState(false);
  // Bumped by each choice: a read that began before the latest choice must not put back the older mode.
  const choices = useRef(0);
  const load = useCallback(async () => {
    const at = choices.current;
    const [m, c] = await Promise.all([aiModeStore.get(), consentStore.get()]);
    if (choices.current === at) setModeState(m);
    setConsentNever(c === "never");
  }, []);
  useEffect(() => {
    const reload = () => void load().catch((error: unknown) => console.error("Could not read the AI settings", error));
    reload();
    const changed = chrome.storage.onChanged;
    const listener = (changes: Record<string, unknown>, area: string) => {
      if (area === "local" && ("aiMode" in changes || "cloudConsent" in changes)) reload();
    };
    changed?.addListener(listener);
    return () => changed?.removeListener(listener);
  }, [load]);
  const setMode = async (m: AiMode) => {
    const at = ++choices.current;
    setSaveFailed(false);
    try {
      await aiModeStore.set(m);
      if (choices.current === at) setModeState(m);
    } catch (error) {
      console.error("Could not save the AI mode", error);
      setSaveFailed(true);
      choices.current++; // the stored mode wins again
      await load().catch((readError: unknown) => console.error("Could not read the AI settings", readError));
    }
  };
  return { mode, consentNever, saveFailed, setMode: (m: AiMode) => void setMode(m) };
}

// The AI mode control of mockups/Settings.dc.html, opened from the panel footer (decision 020, option 3).
// Focus moves to the heading when the card opens, so a keyboard or screen reader user lands in it.
export function SettingsCard({ mode, saveFailed, onChange, onDone }: { mode: AiMode; saveFailed: boolean; onChange: (m: AiMode) => void; onDone: () => void }) {
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => heading.current?.focus(), []);
  return (
    <section aria-labelledby="settings-heading" className="flex flex-col rounded-xl border border-[#E4E7EC] bg-white px-4 pb-4 pt-3.5">
      <h2 id="settings-heading" ref={heading} tabIndex={-1} className="text-base font-semibold leading-snug outline-none">Settings</h2>
      <AiModeControl value={mode} onChange={onChange} />
      {saveFailed && <p role="alert" className="pb-3 text-[13px] text-[#B42318]">Could not save this setting. Try again.</p>}
      <Button variant="secondary" className={`min-h-11 rounded-lg text-sm font-semibold ${SECONDARY_COLOURS}`} onPress={onDone}>Done</Button>
    </section>
  );
}
