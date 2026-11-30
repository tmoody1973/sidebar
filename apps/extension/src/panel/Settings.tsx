import { useCallback, useEffect, useRef, useState } from "react";
import { Button } from "@heroui/react";
import { AiModeControl, chromeStorageAiMode, chromeStorageConsent, CloudConsentControl, type AiMode, type CloudConsent } from "@sidebar/ui";
import { SECONDARY_COLOURS } from "./StateCard";

const aiModeStore = chromeStorageAiMode();
const consentStore = chromeStorageConsent();

const SAVE_FAILED = "Could not save this setting. Try again.";
const READ_FAILED = "Could not read this setting.";

// One stored setting, read when the panel starts, after this panel writes it, and whenever another Sidebar page
// changes it. `value` is null until read, and again when it cannot be read: the panel never shows a value the store
// does not hold. A choice is shown once saved; a failed save shows the stored value again.
function useStoredSetting<T>(store: { get(): Promise<T>; set(v: T): Promise<void> }, key: string) {
  const [value, setValue] = useState<T | null>(null);
  const [readFailed, setReadFailed] = useState(false);
  const [saveFailed, setSaveFailed] = useState(false);
  // Bumped by each choice: a read that began before the latest choice must not put back the older value.
  const choices = useRef(0);
  const load = useCallback(async () => {
    const at = choices.current;
    try {
      const v = await store.get();
      if (choices.current !== at) return;
      setValue(v);
      setReadFailed(false);
    } catch (error) {
      console.error(`Could not read the setting ${key}`, error);
      if (choices.current !== at) return;
      setValue(null); // not known: fail closed (no cloud is offered while either setting is null)
      setReadFailed(true);
    }
  }, [store, key]);
  useEffect(() => {
    void load();
    const changed = chrome.storage.onChanged;
    const listener = (changes: Record<string, unknown>, area: string) => {
      if (area === "local" && key in changes) void load();
    };
    changed?.addListener(listener);
    return () => changed?.removeListener(listener);
  }, [load, key]);
  const choose = async (v: T) => {
    const at = ++choices.current;
    setSaveFailed(false);
    try {
      await store.set(v);
      if (choices.current !== at) return;
      setValue(v);
      setReadFailed(false);
    } catch (error) {
      console.error(`Could not save the setting ${key}`, error);
      setSaveFailed(true);
      choices.current++; // the stored value wins again
      await load();
    }
  };
  const note = saveFailed ? SAVE_FAILED : readFailed ? READ_FAILED : undefined;
  return { value, note, choose: (v: T) => void choose(v) };
}

// The reader's AI mode and saved cloud consent (decision 020, option 3). Both null until read.
export function useCloudSettings() {
  const mode = useStoredSetting<AiMode>(aiModeStore, "aiMode");
  const consent = useStoredSetting<CloudConsent>(consentStore, "cloudConsent");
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
      <Button variant="secondary" className={`min-h-11 rounded-lg text-sm font-semibold ${SECONDARY_COLOURS}`} onPress={onDone}>Done</Button>
    </section>
  );
}
