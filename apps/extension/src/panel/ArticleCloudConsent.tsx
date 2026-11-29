import { useId, useRef, useState } from "react";
import { approveCloudStep, type CloudApproval } from "@sidebar/ai";

// The amber card of mockups/PanelRelated.dc.html ("Use the cloud for this one?"), for article text.
// Hard rule 2(a): asked every time, says exactly what would be sent, no "always allow".
export const CONSENT_COPY = {
  read: {
    title: "Use the cloud for this article?",
    body: "The on-device model is not ready on this computer. To find the bills in this story, Sidebar would send the sentences that mention a bill number, plus the headline and dateline, to Google's Gemini model in the cloud. Your profile and notes stay here. Sidebar asks every time.",
  },
  related: {
    title: "Use the cloud to look for related bills?",
    body: "To find this story's topic, Sidebar would send the headline and the first 6,000 characters of this article to Google's Gemini model in the cloud. Your profile and notes stay here. Sidebar asks every time.",
  },
} as const;

// Plain buttons, not HeroUI: the amber fill and border are fixed colours, and a HeroUI variant would fight them.
const BUTTON = "min-h-11 flex-1 rounded-lg px-3 text-[13px] font-semibold";

export function ArticleCloudConsent({ step, onSend, onStay }: { step: "read" | "related"; onSend: (approval: CloudApproval) => void; onStay: () => void }) {
  const { title, body } = CONSENT_COPY[step];
  const headingId = useId();
  // One consent, one approval: the ref blocks a second press at once (state alone updates too late); the state disables the buttons.
  const sent = useRef(false);
  const [done, setDone] = useState(false);
  const send = () => {
    if (sent.current) return;
    sent.current = true;
    setDone(true);
    try {
      onSend(approveCloudStep(step, body));
    } catch (error) {
      // Nothing started: release the latch so the reader is not left on a dead card.
      console.error("Could not start the cloud step", error);
      sent.current = false;
      setDone(false);
    }
  };
  const stay = () => {
    if (!sent.current) onStay();
  };
  return (
    <section aria-labelledby={headingId} className="flex flex-col gap-2.5 rounded-xl border border-[#F2C894] bg-[#FDF0E1] p-3.5">
      <h2 id={headingId} className="text-sm font-semibold text-[#7A3A05]">{title}</h2>
      <p className="text-[13px] leading-[1.45] text-[#7A3A05]">{body}</p>
      <div className="flex gap-2">
        {/* The only place an approval is minted: pressing this button. */}
        <button type="button" className={`${BUTTON} border-0 bg-[#9A4A06] text-white hover:bg-[#7A3A05] active:bg-[#5F2D04] disabled:opacity-60`} disabled={done} onClick={send}>
          Send article text
        </button>
        <button type="button" className={`${BUTTON} border border-[#C98A4B] bg-white text-[#7A3A05] hover:bg-[#FDF0E1] active:bg-[#F8E2C8] disabled:opacity-60`} disabled={done} onClick={stay}>
          Stay on-device
        </button>
      </div>
    </section>
  );
}
