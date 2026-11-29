import type { AiMode } from "./aiMode";

const OPTIONS: { mode: AiMode; text: string }[] = [
  { mode: "device-only", text: "On-device only" },
  { mode: "device-first", text: "On-device first" },
];
const BASE = "min-h-11 rounded-lg border px-[14px] text-[13px]";
const ON = "border-[#1F4FD8] bg-[#E3ECFF] text-[#163BA6] font-semibold";
const OFF = "border-[#D0D5DD] bg-white text-[#344054] font-medium";

// Controlled: the caller reads and writes the store. Two plain buttons, as in mockups/Settings.dc.html (HeroUI has no such group).
export function AiModeControl({ value, onChange }: { value: AiMode; onChange: (m: AiMode) => void }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2 py-[14px]">
      <div className="min-w-0 flex-1 basis-[300px]">
        <div className="text-sm font-semibold">AI mode</div>
        <div className="mt-0.5 text-[13px] leading-[1.45] text-[#475467]">On-device only turns off every cloud feature.</div>
      </div>
      <div role="group" aria-label="AI mode" className="flex flex-wrap gap-1.5">
        {OPTIONS.map((o) => (
          <button key={o.mode} type="button" aria-pressed={value === o.mode} onClick={() => onChange(o.mode)} className={`${BASE} ${value === o.mode ? ON : OFF}`}>
            {o.text}
          </button>
        ))}
      </div>
    </div>
  );
}
