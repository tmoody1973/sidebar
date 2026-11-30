import { useState } from "react";
import { Skeleton } from "@heroui/react";
import type { LedgerRow } from "@sidebar/core";
import { saveBill } from "@sidebar/ui";
import { db, ensureSignedIn, ledger } from "../firebase";
import { BillCard, LookupErrorCard } from "./BillCard";
import { LEDGER_SHOWS } from "./articleRows";
import { NoNumberPrompt } from "./NoNumberPrompt";
import { StateCard } from "./StateCard";
import type { PipelineResult } from "./pipeline";
import type { Place, RelatedResult, Stage } from "./related";
import { placeNames, RelatedBills } from "./RelatedBills";

// The results area of the panel: what one read (and its related search) found, in each of its states.

// Which model read the article (via) or looked for related bills (relatedVia). "cloud" only ever under an approval.
export type Via = "device" | "cloud";

// Whether this article's text may have left the device, from the same rows the footer reads, so a card and the footer
// cannot disagree. The ledger's own rule for private text that left: a private-door row not on the device, grouped or not
// (an unexpected cloud row counts: fail closed). null rows: not readable, so it may have.
export const articleTextSent = (rows: readonly LedgerRow[] | null): boolean => rows === null || rows.some((r) => r.door === "private" && r.where !== "on-device");

// The related search on screen: running (with the step it is on), finished, or not asked for yet.
export type RelatedShown = RelatedResult | { state: "searching"; stage: Stage } | null;

// The loading line names what the related search is doing now.
export function stageLine(stage: Stage): string {
  if (stage.step === "topics") return "Looking for related bills… finding this story's topic.";
  if (stage.step === "searching") return `Looking for related bills… searching ${placeNames(stage.places)}.`;
  return `Looking for related bills… checking ${stage.count} official ${stage.count === 1 ? "bill" : "bills"} against the story.`;
}

// No bill card at all (no number, or none matched): look for related bills instead.
const needsRelated = (r: PipelineResult) => r.state === "empty" || (r.state === "results" && r.cards.length === 0);

// The skeleton card of States.dc.html: seven bars, hidden from assistive tech; the line above it is the announcement.
const BARS = [
  "h-5 w-2/5 rounded-md bg-[#E4E7EC]", "h-3.5 w-3/4 rounded-md bg-[#E4E7EC]", "h-1.5 w-full rounded-[3px] bg-[#E4E7EC]",
  "h-3 w-full rounded-md bg-[#EEF0F3]", "h-3 w-[90%] rounded-md bg-[#EEF0F3]", "h-3 w-3/5 rounded-md bg-[#EEF0F3]", "h-11 w-full rounded-lg bg-[#E4E7EC]",
];

export function Reading({ label }: { label: string }) {
  return (
    <div className="flex flex-col gap-3" aria-busy="true">
      <p role="status" className="text-[13px] text-[#344054]">{label}</p>
      <div aria-hidden="true" className="flex flex-col gap-3 rounded-xl border border-[#E4E7EC] bg-white p-4">
        {BARS.map((c) => <Skeleton key={c} data-skeleton-bar="" className={c} />)}
      </div>
    </div>
  );
}

function OfflineCard({ found }: { found: string[] }) {
  const [shown, setShown] = useState(false);
  const n = found.length;
  return (
    <>
      <StateCard
        title="You are offline"
        body={`Sidebar can still read this article on your device. It found ${n} bill${n === 1 ? "" : "s"}. Status lookups will run when you reconnect.`}
        primary={{ label: "Show what was found", onPress: () => setShown(true), expanded: shown }}
      />
      {shown && (n === 0 ? <p className="text-sm text-[#344054]">No bill numbers were found.</p> : <ul className="flex flex-col gap-1 text-sm font-medium">{found.map((f) => <li key={f}>{f}</li>)}</ul>)}
    </>
  );
}

// Whether Results renders a filled button for these inputs. Keep in step with the branches of Results below.
export function resultsHavePrimary(result: PipelineResult, related: RelatedShown, online: boolean, canSearch = true): boolean {
  if (related === null && needsRelated(result) && online && canSearch) return true; // Look for related bills
  if (related?.state === "searching") return false; // only the loading line (Read is hidden too)
  if (related) return related.state === "error"; // Retry; related bills and "none" show no filled button
  if (result.state === "offline") return true; // Show what was found
  if (result.state === "results") return result.cards.length > 0; // Save to docket / Retry
  return false;
}

// searchVia: which model looks (or looked) for related bills; the copy must not say "never the article" for the cloud.
// (No readVia: a story with no bill number never reaches a model, so "read on your device" stays true after a cloud read.)
// articleSent: articleTextSent(the article's rows); when true no card may say the article went nowhere. The related error card
// also counts its own step: a cloud call whose ledger write failed leaves no row (searchVia "cloud").
// nothingSent: sentNothing(the article's rows); only then may the no-number prompt say nothing has left the device.
// canSearch: false when neither the on-device model nor the cloud can run a related search; no button is offered then.
// places: where the prompt's boxes start (the places the reader last chose for this article; both on a fresh read).
export function Results({ result, related, saved, searchVia = "device", articleSent = false, nothingSent, canSearch = true, places, onWatch, onRetry, onLookForRelated, onSummarySettled }: {
  result: PipelineResult;
  related: RelatedShown;
  saved: Set<string>;
  searchVia?: Via;
  articleSent?: boolean;
  nothingSent: boolean;
  canSearch?: boolean;
  places?: Place[];
  onRetry: () => void;
  // places: the places ticked on the prompt; none (Retry) means the places of the last search.
  onLookForRelated: (places?: Place[]) => void;
  // Watch the topic of this story: the search words and the places searched. None: no button is drawn.
  onWatch?: (input: { phrases: string[]; places: Place[] }) => Promise<void>;
  onSummarySettled?: () => void;
}) {
  if (related === null && needsRelated(result) && navigator.onLine && canSearch) return <NoNumberPrompt onSearch={onLookForRelated} lookedUp={result.state === "results"} nothingSent={nothingSent} cloudSearch={searchVia === "cloud"} initialPlaces={places} />;
  if (related?.state === "searching") return <Reading label={stageLine(related.stage)} />;
  if (related?.state === "related") return <RelatedBills picks={related.picks} judged={related.judged} searched={related.searched} failed={related.failed} stopped={related.stopped === true} via={searchVia} onWatch={onWatch && (() => onWatch({ phrases: related.keywords, places: related.searched }))} />;
  if (related?.state === "none") {
    const topic = related.keywords[0];
    // Nothing was searched (no usable phrase, or no place): say why, and claim nothing about what was sent (on the cloud
    // path the article text went to find the topic; the footer says so).
    if (related.reason === "not-searched" || !topic || related.searched.length === 0)
      return <StateCard title="No topic found to search for" body="Sidebar could not pick out a policy topic to search for in this story, so it searched no official records." />;
    return (
      <StateCard
        title="No pending legislation found for this story" body={`Sidebar found the topic "${topic}" but no bill in ${placeNames(related.searched, "or")} matches it yet.`}
        primary={onWatch ? { label: "Watch this topic", onPress: () => void onWatch({ phrases: related.keywords, places: related.searched }) } : undefined}
      />
    );
  }
  if (related?.state === "error") {
    // One place answered and another could not be reached: the search is not complete (never "no bill matches" on half an answer).
    const opening =
      related.searched.length > 0 && related.failed.length > 0
        ? `Sidebar searched ${placeNames(related.searched)} but could not reach the records for ${placeNames(related.failed)}, so the search is not complete.`
        : "This story does not cite a bill number, and the search for related bills did not finish.";
    return (
      <StateCard
        title="Could not search the official records"
        body={`${opening} ${articleSent || searchVia === "cloud" ? LEDGER_SHOWS : "Your article was not sent anywhere."}`}
        primary={{ label: "Retry", onPress: () => onLookForRelated() }}
      />
    );
  }
  if (result.state === "unreadable") return <StateCard title="Sidebar could not read this page" body="Select the text and try again." />;
  if (result.state === "empty") return <StateCard title="No bill number found in this story" body="Sidebar read this article on your device and did not find a bill cited by number." />;
  if (result.state === "offline") return <OfflineCard found={result.found} />;
  if (result.cards.length === 0) return <StateCard title="No bill number found in this story" body="Sidebar found possible bill numbers but could not match any to an official record, so none is shown." />;
  return (
    <div className="flex flex-col gap-3">
      <p className="text-[13px] font-semibold">{result.cards.length === 1 ? "1 bill found in this article" : `${result.cards.length} bills found in this article`}</p>
      {result.cards.map((card) =>
        card.kind === "card" ? (
          <BillCard key={card.record.billId} result={card} saved={saved.has(card.record.billId)} onSave={async () => saveBill(db, await ensureSignedIn(), card.record, ledger)} onSummarySettled={onSummarySettled} />
        ) : <LookupErrorCard key={card.billId} billId={card.billId} label={card.label} articleSent={articleSent} onRetry={onRetry} />,
      )}
    </div>
  );
}
