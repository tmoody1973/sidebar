import type { AiMode } from "./aiMode";
import type { CloudConsent } from "./consent";

const BASE = "min-h-11 rounded-lg border px-[14px] text-[13px]";
const ON = "border-[#1F4FD8] bg-[#E3ECFF] text-[#163BA6] font-semibold";
const OFF = "border-[#D0D5DD] bg-white text-[#344054] font-medium";

// One row of mockups/Settings.dc.html (lines 40-49): label, help line, and plain aria-pressed buttons (HeroUI has no such group).
// Controlled: the caller reads and writes the store. value null: not known (not read yet, or unreadable), so nothing is pressed.
// note: a line under the row about this setting (a failed save or read).
export function SettingRow<T extends string>({ label, help, options, value, note, onChange }: {
  label: string;
  help: string;
  options: readonly { value: T; text: string }[];
  value: T | null;
  note?: string;
  onChange: (v: T) => void;
}) {
  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2 border-t border-[#F0F2F5] py-[14px]">
        <div className="min-w-0 flex-1 basis-[300px]">
          <div className="text-sm font-semibold">{label}</div>
          <div className="mt-0.5 text-[13px] leading-[1.45] text-[#475467]">{help}</div>
        </div>
        <div role="group" aria-label={label} className="flex flex-wrap gap-1.5">
          {options.map((o) => (
            <button key={o.value} type="button" aria-pressed={value === o.value} onClick={() => onChange(o.value)} className={`${BASE} ${value === o.value ? ON : OFF}`}>
              {o.text}
            </button>
          ))}
        </div>
      </div>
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
