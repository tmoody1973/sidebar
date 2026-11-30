import { useCallback, useEffect, useRef, useState } from "react";
import type { DeviceSettings, SettingsStore } from "./store";

export const SAVE_FAILED = "Could not save this setting. Try again.";
export const READ_FAILED = "Could not read this setting.";

// One stored setting, read when the page starts, after this page writes it, and whenever another Sidebar page (or tab)
// changes it. `value` is null until read, and again when it cannot be read: a page never shows a value the store does
// not hold. A choice is shown once saved; a failed save shows the stored value again.
export function useDeviceSetting<K extends keyof DeviceSettings>(store: SettingsStore, key: K) {
  const [value, setValue] = useState<DeviceSettings[K] | null>(null);
  const [readFailed, setReadFailed] = useState(false);
  const [saveFailed, setSaveFailed] = useState(false);
  // Bumped by each choice: a read that began before the latest choice must not put back the older value.
  const choices = useRef(0);
  const load = useCallback(async () => {
    const at = choices.current;
    try {
      const v = await store.get(key);
      if (choices.current !== at) return;
      setValue(v);
      setReadFailed(false);
    } catch (error) {
      console.error(`Could not read the setting ${key}`, error);
      if (choices.current !== at) return;
      setValue(null); // not known: fail closed
      setReadFailed(true);
    }
  }, [store, key]);
  useEffect(() => {
    void load();
    return store.subscribe(key, () => void load());
  }, [load, store, key]);
  // Resolves true when the choice was saved, false when it was not (the note says so).
  const choose = async (v: DeviceSettings[K]): Promise<boolean> => {
    const at = ++choices.current;
    setSaveFailed(false);
    try {
      await store.set(key, v);
      if (choices.current !== at) return true; // a newer choice took over; this one was saved
      setValue(v);
      setReadFailed(false);
      return true;
    } catch (error) {
      console.error(`Could not save the setting ${key}`, error);
      setSaveFailed(true);
      choices.current++; // the stored value wins again
      await load();
      return false;
    }
  };
  const note = saveFailed ? SAVE_FAILED : readFailed ? READ_FAILED : undefined;
  return { value, note, choose };
}
