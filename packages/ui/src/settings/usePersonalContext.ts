import { useCallback, useEffect, useRef, useState } from "react";
import { PERSONAL_CONTEXT_MAX, type SettingsStore } from "./store";
import { useDeviceSetting } from "./useDeviceSetting";

const SAVE_DELAY_MS = 800;
export const SHORTENED = `Shortened to ${PERSONAL_CONTEXT_MAX} characters.`;

// The personal-context text and when it is saved: on blur, and 800 ms after typing stops. Shared by Settings and
// Onboarding. Rule 2: saved on this device only, never sent, never put in a ledger row, never logged.
// onSaved: called after each successful save (Onboarding also records the state then).
export function usePersonalContext(settings: SettingsStore, onSaved?: () => void) {
  const setting = useDeviceSetting(settings, "personalContext");
  const [draft, setDraft] = useState("");
  const [dirty, setDirty] = useState(false);
  const [saved, setSaved] = useState(false);
  const [shortened, setShortened] = useState(false);
  const draftRef = useRef(draft);
  const lastSaved = useRef<string | null>(null);
  const settingRef = useRef(setting);
  settingRef.current = setting;
  const onSavedRef = useRef(onSaved);
  onSavedRef.current = onSaved;

  // Follow the store until the reader starts typing.
  useEffect(() => {
    if (setting.value !== null && !dirty) {
      setDraft(setting.value);
      draftRef.current = setting.value;
      lastSaved.current = setting.value;
    }
  }, [setting.value, dirty]);

  const save = useCallback(async (text: string) => {
    const current = settingRef.current;
    if (current.value === null || text === lastSaved.current) return; // unreadable: never overwritten; unchanged: nothing to do
    const before = lastSaved.current;
    lastSaved.current = text;
    if (await current.choose(text)) {
      if (draftRef.current === text) {
        setDirty(false);
        setSaved(true);
        onSavedRef.current?.();
      }
    } else {
      lastSaved.current = before; // the next blur or pause tries again; the typed text stays
    }
  }, []);

  useEffect(() => {
    if (!dirty) return;
    const timer = setTimeout(() => void save(draft), SAVE_DELAY_MS);
    return () => clearTimeout(timer);
  }, [dirty, draft, save]);

  const change = (text: string) => {
    const cut = text.length > PERSONAL_CONTEXT_MAX ? text.slice(0, PERSONAL_CONTEXT_MAX) : text;
    setShortened(cut !== text);
    setDraft(cut);
    draftRef.current = cut;
    setDirty(true);
    setSaved(false);
  };

  return { draft, change, blur: () => void save(draftRef.current), known: setting.value !== null, note: setting.note, saved, shortened };
}
