import { useEffect, useId, useRef, useState } from "react";
import { approveCloudStep, finishCloudStep, type CloudApproval } from "@sidebar/ai";
import type { Page } from "./pipeline";

// The amber card of mockups/PanelRelated.dc.html ("Use the cloud for this one?"), for article text.
// Hard rule 2(a): asked every time, says exactly what would be sent, no "always allow".
// `sent`: the ledger's account of the same send, in the past tense (the card says what would be sent; the ledger, what was).
// The read step's card and ledger text share one phrase, so they cannot drift apart. It is what packages/core
// candidates.ts snippetAround sends for every number: the sentence before, the one that names it and the one after.
const AROUND = "the sentences around each bill number";
const WINDOW = "(the one before, the one that names it and the one after)";
const TO_GEMINI = "to Google's Gemini model in the cloud.";
const STAYS = "Your profile and notes stay here. Sidebar asks every time.";
export const CONSENT_COPY = {
  read: {
    sent: `With your approval, Sidebar sent ${AROUND} in this article ${WINDOW}, plus its headline and dateline, ${TO_GEMINI}`,
    title: "Use the cloud for this article?",
    // The second sentence is the title check (reader.ts checkTitleFits): the same sentences again, with public record text.
    body: `The on-device model is not ready on this computer. To find the bills in this story, Sidebar would send ${AROUND} ${WINDOW}, plus the headline and dateline, ${TO_GEMINI} If a number matches an official record, those sentences are sent again, in up to six requests, with that record's official titles and the start of its summary, so the model can check it is the same bill. ${STAYS}`,
  },
  related: {
    sent: `With your approval, Sidebar sent the headline and the first 6,000 characters of this article ${TO_GEMINI}`,
    title: "Use the cloud to look for related bills?",
    // The search's own ledger row (firebase.ts searchRelated) records the search words and member IDs it sends.
    body: `To find this story's topic, Sidebar would send the headline and the first 6,000 characters of this article ${TO_GEMINI} A few search words, up to two policy-area names, and the ID numbers of any lawmakers it recognizes, would then go to Sidebar's server to search the official records. If that search finds bills, the headline and the first 2,500 characters are sent to the cloud model again, in up to six requests, with those bills' official titles and descriptions, so it can judge which are related. ${STAYS}`,
  },
} as const;

// Plain buttons, not HeroUI: the amber fill and border are fixed colours, and a HeroUI variant would fight them.
const BUTTON = "min-h-11 flex-1 rounded-lg px-3 text-[13px] font-semibold";
const MAX_TITLE = 90;

// The article being approved: its title (at most 90 characters, the last an ellipsis), else the page's host.
function articleLabel({ title, url }: Pick<Page, "title" | "url">): string {
  const t = title.trim();
  if (t) return t.length > MAX_TITLE ? `${t.slice(0, MAX_TITLE - 1)}…` : t;
  try {
    return url ? new URL(url).host : "";
  } catch {
    return "";
  }
}

export function ArticleCloudConsent({ step, article, onSend, onStay }: {
  step: "read" | "related";
  /** The page this consent is for, read when the card opened. */
  article: Pick<Page, "title" | "url">;
  onSend: (approval: CloudApproval) => void;
  onStay: () => void;
}) {
  const { title, body, sent: describes } = CONSENT_COPY[step];
  const label = articleLabel(article);
  const headingId = useId();
  // The card replaces what was on screen, so focus moves to its heading when it opens (as the settings card does).
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => heading.current?.focus(), []);
  // One consent, one approval: the ref blocks a second press at once (state alone updates too late); the state disables the buttons.
  const sent = useRef(false);
  const [done, setDone] = useState(false);
  const send = () => {
    if (sent.current) return;
    sent.current = true;
    setDone(true);
    let approval: CloudApproval | null = null;
    try {
      approval = approveCloudStep(step, describes);
      onSend(approval);
    } catch (error) {
      // Nothing started: revoke what was minted, then release the latch so the reader is not left on a dead card.
      console.error("Could not start the cloud step", error);
      if (approval) finishCloudStep(approval);
      sent.current = false;
      setDone(false);
    }
  };
  const stay = () => {
    if (!sent.current) onStay();
  };
  return (
    <section aria-labelledby={headingId} className="flex flex-col gap-2.5 rounded-xl border border-[#F2C894] bg-[#FDF0E1] p-3.5">
      <h2 id={headingId} ref={heading} tabIndex={-1} className="text-sm font-semibold text-[#7A3A05] outline-none">{title}</h2>
      <p className="text-[13px] leading-[1.45] text-[#7A3A05]">{body}</p>
      {label && <p className="text-[13px] font-semibold leading-[1.45] text-[#7A3A05]">{`Article: ${label}`}</p>}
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
