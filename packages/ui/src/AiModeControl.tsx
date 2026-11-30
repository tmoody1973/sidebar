import { Button, ToggleButton, ToggleButtonGroup } from "@heroui/react";
import type { AiMode } from "./aiMode";
import type { CloudConsent } from "./consent";

// Option look from mockups/Settings.dc.html (lines 40-49): 44 px, 13px; pressed blue, not pressed white.
export const OPTION_CLASS =
  "min-h-11 rounded-lg border border-[#D0D5DD] bg-white px-[14px] text-[13px] font-medium text-[#344054] data-[selected=true]:border-[#1F4FD8] data-[selected=true]:bg-[#E3ECFF] data-[selected=true]:font-semibold data-[selected=true]:text-[#163BA6] data-[disabled=true]:cursor-not-allowed data-[disabled=true]:opacity-60 aria-disabled:cursor-not-allowed aria-disabled:opacity-60";

// One row of mockups/Settings.dc.html: label, help line, and a HeroUI ToggleButtonGroup (single choice, detached buttons).
// Controlled: the caller reads and writes the store. value null: not known (not read yet, or unreadable), so nothing is pressed.
// note: a line under the row about a failed save or read (an alert). detail: a quiet line about the row (why an option is off).
// disabledValues: options that cannot be chosen yet. A row with one option is an action button (onChange gets that value).
export function SettingRow<T extends string>({ label, help, options, value, note, detail, disabledValues = [], onChange }: {
  label: string;
  help: string;
  options: readonly { value: T; text: string }[];
  value: T | null;
  note?: string;
  detail?: string;
  disabledValues?: readonly T[];
  onChange: (v: T) => void;
}) {
  const single = options.length === 1 ? options[0]! : null;
  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2 border-t border-[#F0F2F5] py-[14px]">
        <div className="min-w-0 flex-1 basis-[300px]">
          <div className="text-sm font-semibold">{label}</div>
          <div className="mt-0.5 text-[13px] leading-[1.45] text-[#475467]">{help}</div>
        </div>
        {single ? (
          <Button variant="secondary" aria-label={`${single.text} ${label.toLowerCase()}`} onPress={() => onChange(single.value)} className="min-h-11 rounded-lg border border-[#D0D5DD] bg-white px-[14px] text-[13px] font-medium text-[#344054]">
            {single.text}
          </Button>
        ) : (
          <ToggleButtonGroup
            aria-label={label}
            selectionMode="single"
            disallowEmptySelection
            isDetached
            selectedKeys={value === null ? [] : [value]}
            onSelectionChange={(keys) => {
              const [id] = [...keys];
              const picked = options.find((o) => o.value === id);
              if (picked && !disabledValues.includes(picked.value)) onChange(picked.value);
            }}
            className="flex-wrap gap-1.5"
          >
            {options.map((o) => (
              <ToggleButton key={o.value} id={o.value} isDisabled={disabledValues.includes(o.value)} className={OPTION_CLASS}>
                {o.text}
              </ToggleButton>
            ))}
          </ToggleButtonGroup>
        )}
      </div>
      {detail && <p className="pb-3 text-[13px] leading-[1.45] text-[#475467]">{detail}</p>}
      {note && <p role="alert" className="pb-3 text-[13px] text-[#B42318]">{note}</p>}
    </>
  );
}

const AI_MODES = [
  { value: "device-only", text: "On-device only" },
  { value: "device-first", text: "On-device first" },
] as const satisfies readonly { value: AiMode; text: string }[];

export function AiModeControl({ value, note, onChange }: { value: AiMode | null; note?: string; onChange: (m: AiMode) => void }) {
  return <SettingRow label="AI mode" help="On-device only turns off every cloud feature." options={AI_MODES} value={value} note={note} onChange={onChange} />;
}

// The consent store's values (consent.ts): what to do when a public official summary would go to the cloud.
const CONSENTS = [
  { value: "ask", text: "Ask every time" },
  { value: "always", text: "Always allow" },
  { value: "never", text: "Never" },
] as const satisfies readonly { value: CloudConsent; text: string }[];

export function CloudConsentControl({ value, note, onChange }: { value: CloudConsent | null; note?: string; onChange: (c: CloudConsent) => void }) {
  return <SettingRow label="Cloud consent" help="When a bill is too long for the on-device model." options={CONSENTS} value={value} note={note} onChange={onChange} />;
}
