import { useState } from "react";
import { Button } from "@heroui/react";

// Consent card (rule 3): says exactly what would leave the device, and offers to keep everything on it.
export function CloudConsent({ label, reason, onAccept, onDecline }: {
  label: string;
  reason: "too-long" | "no-model";
  onAccept: (remember: boolean) => void;
  onDecline: (remember: boolean) => void;
}) {
  const [remember, setRemember] = useState(false);
  const why = reason === "too-long" ? "too long for your device" : "not something this browser can summarize on the device";
  return (
    <div className="flex flex-col gap-3 rounded-lg border border-[#E4E7EC] bg-[#F9FAFB] p-4" role="group" aria-labelledby="cloud-consent-title">
      <h3 id="cloud-consent-title" className="text-[15px] font-semibold">Summarize in the cloud?</h3>
      <p className="text-sm leading-relaxed text-[#344054]">
        This bill's official summary is {why}. Sidebar can send the public official summary of {label} — not the article you are reading — to Google's Gemini model in the cloud.
      </p>
      <label className="flex min-h-11 items-center gap-2 text-sm text-[#344054]">
        <input type="checkbox" className="size-4" checked={remember} onChange={(e) => setRemember(e.target.checked)} />
        Remember my choice
      </label>
      <div className="flex flex-wrap items-center gap-4">
        <Button className="min-h-11" onPress={() => onAccept(remember)}>Summarize in the cloud</Button>
        <button type="button" onClick={() => onDecline(remember)} className="min-h-11 text-sm font-medium text-[#1F4FD8] underline">
          Keep everything on this device
        </button>
      </div>
    </div>
  );
}
