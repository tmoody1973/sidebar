import { Description, Label, TextArea, TextField } from "@heroui/react";
import { PERSONAL_CONTEXT_MAX, type SettingsStore } from "./store";
import { SHORTENED, usePersonalContext } from "./usePersonalContext";

export const PERSONAL_CONTEXT_PLACEHOLDER = "e.g. I rent, have employer insurance, two kids in public school";
// NEW WORDING for the owner to review (plan 2A, D3a): the input exists before the feature that reads it.
const NOT_USED_YET = "Sidebar does not use this yet. When it does, it stays on this device.";

// mockups/Settings.dc.html lines 57-64. Rule 2: this text is saved on this device only (see usePersonalContext).
export function PersonalContext({ settings }: { settings: SettingsStore }) {
  const ctx = usePersonalContext(settings);
  return (
    <section aria-labelledby="context-heading" className="flex flex-col gap-2.5 rounded-xl border border-[#E4E7EC] bg-white px-6 py-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id="context-heading" className="text-[17px] font-semibold">Personal context</h2>
        <span className="rounded-[10px] bg-[#E3F4EE] px-[9px] py-1 text-xs font-medium text-[#0B6B50]">Never leaves this device</span>
      </div>
      <TextField value={ctx.draft} onChange={ctx.change} onBlur={ctx.blur} isDisabled={!ctx.known} fullWidth className="gap-2.5">
        <Label className="text-[13px] font-normal text-[#475467]">Describe yourself in a sentence or two. Sidebar uses it to explain what a bill means for you.</Label>
        <TextArea rows={3} maxLength={PERSONAL_CONTEXT_MAX} placeholder={PERSONAL_CONTEXT_PLACEHOLDER} className="w-full resize-y rounded-lg border border-[#D0D5DD] bg-white px-3 py-2.5 text-sm" />
        <Description className="text-[13px] text-[#475467]">Up to {PERSONAL_CONTEXT_MAX} characters.</Description>
      </TextField>
      {ctx.shortened && <p className="text-[13px] text-[#475467]">{SHORTENED}</p>}
      <p className="text-[13px] text-[#475467]">{NOT_USED_YET}</p>
      {ctx.note && <p role="alert" className="text-[13px] text-[#B42318]">{ctx.note}</p>}
      <p role="status" className="min-h-4 text-[13px] text-[#0B6B50]">{ctx.saved ? "Saved on this device." : ""}</p>
    </section>
  );
}
