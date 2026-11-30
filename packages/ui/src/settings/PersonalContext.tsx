import { useCallback, useEffect, useRef, useState } from "react";
import { Description, Label, TextArea, TextField } from "@heroui/react";
import { PERSONAL_CONTEXT_MAX, type SettingsStore } from "./store";
import { useDeviceSetting } from "./useDeviceSetting";

const SAVE_DELAY_MS = 800;
export const PERSONAL_CONTEXT_PLACEHOLDER = "e.g. I rent, have employer insurance, two kids in public school";
// NEW WORDING for the owner to review (plan 2A, D3a): the input exists before the feature that reads it.
const NOT_USED_YET = "Sidebar does not use this yet. When it does, it stays on this device.";
const SHORTENED = `Shortened to ${PERSONAL_CONTEXT_MAX} characters.`;

// mockups/Settings.dc.html lines 57-64. Rule 2: this text is saved on this device only. It is never sent, never put in a
// ledger row and never logged (the boundary test scans for it).
export function PersonalContext({ settings }: { settings: SettingsStore }) {
  const setting = useDeviceSetting(settings, "personalContext");
  const [draft, setDraft] = useState("");
  const [dirty, setDirty] = useState(false);
  const [saved, setSaved] = useState(false);
  const [shortened, setShortened] = useState(false);
  const draftRef = useRef(draft);
  const lastSaved = useRef<string | null>(null);
  const known = setting.value !== null;
  const settingRef = useRef(setting);
  settingRef.current = setting;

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

  return (
    <section aria-labelledby="context-heading" className="flex flex-col gap-2.5 rounded-xl border border-[#E4E7EC] bg-white px-6 py-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id="context-heading" className="text-[17px] font-semibold">Personal context</h2>
        <span className="rounded-[10px] bg-[#E3F4EE] px-[9px] py-1 text-xs font-medium text-[#0B6B50]">Never leaves this device</span>
      </div>
      <TextField value={draft} onChange={change} onBlur={() => void save(draftRef.current)} isDisabled={!known} fullWidth className="gap-2.5">
        <Label className="text-[13px] font-normal text-[#475467]">Describe yourself in a sentence or two. Sidebar uses it to explain what a bill means for you.</Label>
        <TextArea rows={3} maxLength={PERSONAL_CONTEXT_MAX} placeholder={PERSONAL_CONTEXT_PLACEHOLDER} className="w-full resize-y rounded-lg border border-[#D0D5DD] bg-white px-3 py-2.5 text-sm" />
        <Description className="text-[13px] text-[#475467]">Up to {PERSONAL_CONTEXT_MAX} characters.</Description>
      </TextField>
      {shortened && <p className="text-[13px] text-[#475467]">{SHORTENED}</p>}
      <p className="text-[13px] text-[#475467]">{NOT_USED_YET}</p>
      {setting.note && <p role="alert" className="text-[13px] text-[#B42318]">{setting.note}</p>}
      <p role="status" className="min-h-4 text-[13px] text-[#0B6B50]">{saved ? "Saved on this device." : ""}</p>
    </section>
  );
}
