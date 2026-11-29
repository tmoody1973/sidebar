import { useCallback, useEffect, useState } from "react";
import { Button } from "@heroui/react";
import { AiModeControl, chromeStorageAiMode, chromeStorageConsent, type AiMode } from "@sidebar/ui";
import { SECONDARY_COLOURS } from "./StateCard";

const aiModeStore = chromeStorageAiMode();
const consentStore = chromeStorageConsent();

// The reader's AI mode and saved cloud consent, read when the panel starts, after the settings card writes,
// and whenever another Sidebar page changes either one. `mode` is null until read: the cloud is not offered until then.
export function useCloudSettings() {
  const [mode, setModeState] = useState<AiMode | null>(null);
  const [consentNever, setConsentNever] = useState(false);
  const load = useCallback(async () => {
    const [m, c] = await Promise.all([aiModeStore.get(), consentStore.get()]);
    setModeState(m);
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
  // The states change at once; the store write follows, and the cloud door reads the store itself before every call.
  const setMode = (m: AiMode) => {
    setModeState(m);
    aiModeStore.set(m).then(load).catch((error: unknown) => console.error("Could not save the AI mode", error));
  };
  return { mode, consentNever, setMode };
}

// The AI mode control of mockups/Settings.dc.html, opened from the panel footer (decision 020, option 3).
export function SettingsCard({ mode, onChange, onDone }: { mode: AiMode; onChange: (m: AiMode) => void; onDone: () => void }) {
  return (
    <section aria-label="Settings" className="flex flex-col rounded-xl border border-[#E4E7EC] bg-white px-4 pb-4">
      <AiModeControl value={mode} onChange={onChange} />
      <Button variant="secondary" className={`min-h-11 rounded-lg text-sm font-semibold ${SECONDARY_COLOURS}`} onPress={onDone}>Done</Button>
    </section>
  );
}
