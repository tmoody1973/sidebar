import { useCallback, useEffect, useRef, useState } from "react";
import { Button, ProgressBar, Skeleton } from "@heroui/react";
import { checkCandidates, checkTitleFits, findIssues, getModelStatus, judgeRelatedMany, OnDeviceUnavailableError, prepareModel, warmUp, type ModelStatus } from "@sidebar/ai";
import { MEMBERS_US, sentSummary, timed, type LedgerRow } from "@sidebar/core";
import { listDocket, ModelStatusChip, saveBill } from "@sidebar/ui";
import { db, ensureSignedIn, ledger, lookupBill, openOnTheWeb, searchRelated, startFirebase } from "../firebase";
import { BillCard, LookupErrorCard } from "./BillCard";
import { SECONDARY_COLOURS, StateCard } from "./StateCard";
import { runPipeline, type Page, type PipelineResult } from "./pipeline";
import { findRelated, type RelatedResult } from "./related";
import { RelatedBills } from "./RelatedBills";
import { NoNumberPrompt } from "./NoNumberPrompt";
import { readActivePage } from "./readPage";
import { useOnReconnect } from "./useOnReconnect";

type View =
  | { kind: "idle" }
  | { kind: "reading" }
  // since: when the first read of this page started; rows: what this page has written to the ledger since then.
  | { kind: "done"; page: Page; result: PipelineResult; related: RelatedResult | "searching" | null; since: number; rows: LedgerRow[]; saved: Set<string> }
  | { kind: "failed"; message: string };

// No bill card at all (no number, or none matched): look for related bills instead.
const needsRelated = (r: PipelineResult) => r.state === "empty" || (r.state === "results" && r.cards.length === 0);

// ponytail: an operation of this panel still running when the reader reads another article can land in the new article's rows; upgrade: tag each ledger row with the read that started it.
// The rows already shown, then any ledger row written since `since` that is not among them (order kept, nothing dropped).
const withNewRows = (rows: readonly LedgerRow[], all: readonly LedgerRow[], since: number): LedgerRow[] => {
  const known = new Set(rows.map((r) => r.id));
  return [...rows, ...all.filter((r) => r.at >= since && !known.has(r.id))];
};

function Message({ title, body, children }: { title: string; body: string; children?: React.ReactNode }) {
  return (
    <section className="flex flex-col gap-2.5 rounded-xl border border-[#E4E7EC] bg-white p-4">
      <h2 className="text-base font-semibold leading-snug">{title}</h2>
      <p className="text-sm leading-relaxed text-[#344054]">{body}</p>
      {children}
    </section>
  );
}

export function App() {
  const [status, setStatus] = useState<ModelStatus | "preparing" | "checking">("checking");
  const [progress, setProgress] = useState(0);
  const [view, setView] = useState<View>({ kind: "idle" });
  // The page the panel currently shows. A related search for any other page is refused: a click that lands
  // just as a new Read starts must not send the previous story's search words.
  const currentPage = useRef<Page | null>(null);

  const refreshStatus = useCallback(async () => {
    const next = await getModelStatus();
    setStatus(next);
    // Load the model into memory now, so the first "Read this article" does not wait ~10 s for it.
    if (next === "available") warmUp().catch((error: unknown) => console.error("Model warm-up failed", error));
  }, []);

  useEffect(() => {
    startFirebase().catch((error: unknown) => console.error("Firebase start failed", error));
    void refreshStatus();
  }, [refreshStatus]);

  // While the model downloads or gets ready, keep asking Chrome; the panel may have been reopened mid-download.
  useEffect(() => {
    if (status !== "downloading" && status !== "preparing") return;
    const timer = setInterval(() => {
      getModelStatus()
        .then((next) => {
          if (next === "available" || next === "unavailable" || next === "no-interface") setStatus(next);
        })
        .catch((error: unknown) => console.error("Model status check failed", error));
    }, 3000);
    return () => clearInterval(timer);
  }, [status]);

  const getModel = async () => {
    setStatus("downloading");
    try {
      await prepareModel((fraction) => {
        setProgress(fraction);
        if (fraction >= 1) setStatus("preparing");
      });
    } catch (error) {
      console.error("Model preparation failed", error);
    }
    await refreshStatus();
  };

  // Reads the open tab; Retry passes the same page back so a different tab is never read by mistake.
  // Reading the same page again (Retry, reconnect) keeps what the earlier read sent: the footer must never claim less.
  const read = async (samePage?: Page) => {
    const earlier = samePage && view.kind === "done" && view.page === samePage ? view : null;
    currentPage.current = null;
    setView({ kind: "reading" });
    const since = earlier?.since ?? Date.now();
    try {
      await timed("start Firebase", startFirebase);
      const page = samePage ?? (await timed("read page", readActivePage));
      const result = await timed("pipeline", () => runPipeline(page, { checkCandidates, checkTitleFits, lookupBill, online: navigator.onLine, now: new Date() }));
      // Stories with no bill number: the related search waits for the reader's click (NoNumberPrompt).
      const related = null;
      const rows = withNewRows(earlier?.rows ?? [], await ledger.mine(), since);
      const hasCards = navigator.onLine && result.state === "results" && result.cards.some((c) => c.kind === "card");
      let saved = new Set<string>();
      if (hasCards) {
        try {
          saved = new Set((await listDocket(db, await ensureSignedIn(), ledger)).map((e) => e.billId));
        } catch (error) {
          console.error("Could not check saved bills", error); // the cards still show; Save may say "Could not save"
        }
      }
      currentPage.current = page;
      setView({ kind: "done", page, result, related, since, rows, saved });
    } catch (error) {
      if (error instanceof OnDeviceUnavailableError) {
        setStatus(error.status);
        setView({ kind: "idle" });
      } else {
        console.error("Reading the article failed", error);
        setView({ kind: "failed", message: "Sidebar could not read this page. Select the text and try again." });
      }
    }
  };

  // Runs only when the reader presses "Look for related bills": this is the first time anything about the story leaves the device.
  const lookForRelated = async () => {
    if (view.kind !== "done" || currentPage.current !== view.page) return;
    const { page } = view;
    const since = Date.now();
    setView({ ...view, related: "searching" });
    let related: RelatedResult;
    try {
      related = await findRelated(page, { members: MEMBERS_US, findIssues, searchRelated, judgeRelatedMany });
    } catch (error) {
      if (error instanceof OnDeviceUnavailableError) {
        setStatus(error.status);
        setView({ kind: "idle" });
        return;
      }
      console.error("Finding related bills failed", error);
      related = { state: "error" };
    }
    // A failed read must not strand the view on "searching": keep the rows already shown (an empty addition claims no more than was sent).
    const mine = await ledger.mine().catch((error: unknown) => {
      console.error("Could not read the ledger rows", error);
      return [];
    });
    setView((v) => (v.kind === "done" && v.page === page ? { ...v, related, rows: withNewRows(v.rows, mine, since) } : v));
  };

  // A card's summary finished: a cloud summary writes its ledger row after the read, so pick up new rows for this view.
  // Only for the page whose card settled: a late summary must not change another page's footer.
  const refreshRows = async (page: Page) => {
    const mine = await ledger.mine();
    setView((v) => (v.kind === "done" && v.page === page ? { ...v, rows: withNewRows(v.rows, mine, v.since) } : v));
  };

  // The offline card promises "Status lookups will run when you reconnect": read the same page again when the network returns.
  // A running read or a different page means the view is no longer the offline result for the current page, so the hook is inactive.
  useOnReconnect(view.kind === "done" && view.result.state === "offline" && currentPage.current === view.page, () => {
    if (view.kind === "done") void read(view.page);
  });

  const modelReady = status === "available";
  // Read is filled unless the results area shows its own filled button (each screen has one).
  const readIsSecondary = view.kind === "done" && resultsHavePrimary(view.result, view.related, navigator.onLine);

  return (
    <div className="flex min-h-screen flex-col bg-[#F6F7F9] text-[#101828]">
      <header className="flex items-center justify-between gap-2 border-b border-[#E4E7EC] bg-white px-5 py-4">
        <h1 className="font-display text-[18px] font-semibold">Sidebar</h1>
        <ModelStatusChip status={status} />
      </header>

      <main className="flex flex-1 flex-col gap-3.5 px-5 py-4">
        {status === "no-interface" && (
          <Message title="Sidebar needs Google Chrome" body="The on-device model is only available in Google Chrome on a desktop or laptop. Open this page in Google Chrome to use Sidebar. Nothing has been sent." />
        )}
        {status === "unavailable" && (
          <Message title="This computer cannot run the on-device model" body="Sidebar reads articles only on your device, so it cannot read them on this computer. Nothing has been sent." />
        )}
        {status === "downloadable" && (
          <Message title="Get the on-device model" body="Sidebar reads articles with a model that runs on this computer. It downloads once (about 4 GB) and takes a few minutes.">
            <Button className="min-h-11" onPress={getModel}>Get the on-device model</Button>
          </Message>
        )}
        {(status === "downloading" || status === "preparing") && (
          <Message
            title={status === "preparing" ? "Getting the model ready" : `The on-device model is downloading${progress > 0 ? ` (${Math.round(progress * 100)}%)` : ""}`}
            body={status === "preparing" ? "This takes a minute or two after the download." : "This happens once. You can keep reading while it downloads."}
          >
            <ProgressBar aria-label="Model download" value={Math.round(progress * 100)}>
              <ProgressBar.Track>
                <ProgressBar.Fill />
              </ProgressBar.Track>
            </ProgressBar>
          </Message>
        )}

        {modelReady && view.kind !== "reading" && !(view.kind === "done" && view.related === "searching") && (
          <Button variant={readIsSecondary ? "secondary" : "primary"} className={`min-h-11 rounded-lg text-sm font-semibold${readIsSecondary ? ` ${SECONDARY_COLOURS}` : ""}`} onPress={() => void read()}>Read this article</Button>
        )}

        {view.kind === "reading" && <Reading label="Reading this article on your device…" />}

        {view.kind === "failed" && <Message title="Sidebar could not read this page" body={view.message} />}

        {view.kind === "done" && (
          <Results
            result={view.result} related={view.related} saved={view.saved} onRetry={() => void read(view.page)} onLookForRelated={() => void lookForRelated()}
            onSummarySettled={() => void refreshRows(view.page).catch((error: unknown) => console.error("Could not refresh the ledger rows", error))}
          />
        )}

        <PanelFooter rows={view.kind === "done" ? view.rows : null} searching={view.kind === "done" && view.related === "searching"} />
      </main>
    </div>
  );
}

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

const FOOTER_LINK = "inline-flex min-h-11 items-center text-xs text-[#1F4FD8] underline";

// What left the device from this page (code builds the sentence from the ledger), then the ledger link.
// While a related search runs its ledger row is still being written, so the sentence waits.
export function PanelFooter({ rows = null, searching = false }: { rows?: readonly LedgerRow[] | null; searching?: boolean }) {
  // Inline in the sentence (plain link); a 44 px control on the links line.
  const ledger = (className: string) => (
    <button type="button" onClick={() => void chrome.tabs.create({ url: chrome.runtime.getURL("ledger.html") })} className={className}>
      View privacy ledger
    </button>
  );
  return (
    <footer role="contentinfo" className="mt-auto flex flex-col border-t border-[#E4E7EC] pt-3 text-xs leading-normal text-[#475467]">
      {rows && (
        <p>
          {searching ? null : <>{sentSummary(rows)}{" "}</>}
          {ledger("text-[#1F4FD8] underline")}
        </p>
      )}
      <div className="flex flex-wrap gap-x-4">
        <button type="button" onClick={() => void chrome.tabs.create({ url: chrome.runtime.getURL("docket.html") })} className={FOOTER_LINK}>
          Open my docket
        </button>
        <button type="button" onClick={() => void openOnTheWeb().catch((error: unknown) => console.error("Open on the web failed", error))} className={FOOTER_LINK}>
          Open on the web
        </button>
        {!rows && ledger(FOOTER_LINK)}
      </div>
    </footer>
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
export function resultsHavePrimary(result: PipelineResult, related: RelatedResult | "searching" | null, online: boolean): boolean {
  if (related === null && needsRelated(result) && online) return true; // Look for related bills
  if (related === "searching") return false; // only the loading line (Read is hidden too)
  if (related) return related.state === "error"; // Retry; related bills and "none" show no filled button
  if (result.state === "offline") return true; // Show what was found
  if (result.state === "results") return result.cards.length > 0; // Save to docket / Retry
  return false;
}

export function Results({ result, related, saved, onRetry, onLookForRelated, onSummarySettled }: {
  result: PipelineResult;
  related: RelatedResult | "searching" | null;
  saved: Set<string>;
  onRetry: () => void;
  onLookForRelated: () => void;
  onSummarySettled?: () => void;
}) {
  if (related === null && needsRelated(result) && navigator.onLine) return <NoNumberPrompt onSearch={onLookForRelated} lookedUp={result.state === "results"} />;
  if (related === "searching") return <Reading label="Looking for related bills…" />;
  if (related?.state === "related") return <RelatedBills picks={related.picks} judged={related.judged} />;
  if (related?.state === "none") {
    const topic = related.keywords[0];
    const body =
      related.reason === "not-searched" || !topic || !related.jurisdiction
        ? "Sidebar could not tell which legislature this story is about, so it searched nothing."
        : `Sidebar found the topic "${topic}" but no bill in ${related.jurisdiction === "wi" ? "Wisconsin" : "Congress"} matches it yet.`;
    return <StateCard title="No pending legislation found for this story" body={body} />;
  }
  if (related?.state === "error")
    return (
      <StateCard
        title="Could not search the official records"
        body="This story does not cite a bill number, and the search for related bills did not finish. Your article was not sent anywhere."
        primary={{ label: "Retry", onPress: onLookForRelated }}
      />
    );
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
        ) : <LookupErrorCard key={card.billId} billId={card.billId} label={card.label} onRetry={onRetry} />,
      )}
    </div>
  );
}
