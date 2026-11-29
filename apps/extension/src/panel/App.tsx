import { useCallback, useEffect, useRef, useState } from "react";
import { Button, ProgressBar, Skeleton } from "@heroui/react";
import { checkCandidates, checkTitleFits, findIssues, getModelStatus, judgeRelatedMany, OnDeviceUnavailableError, prepareModel, warmUp, type ModelStatus } from "@sidebar/ai";
import { MEMBERS_US, timed } from "@sidebar/core";
import { listDocket, ModelStatusChip, saveBill } from "@sidebar/ui";
import { db, ensureSignedIn, ledger, lookupBill, openOnTheWeb, searchRelated, startFirebase } from "../firebase";
import { BillCard, LookupErrorCard } from "./BillCard";
import { runPipeline, type Page, type PipelineResult } from "./pipeline";
import { findRelated, type RelatedResult } from "./related";
import { RelatedBills } from "./RelatedBills";
import { NoNumberPrompt } from "./NoNumberPrompt";
import { readActivePage } from "./readPage";

type View =
  | { kind: "idle" }
  | { kind: "reading" }
  | { kind: "done"; page: Page; result: PipelineResult; related: RelatedResult | "searching" | null; sent: string[]; saved: Set<string> }
  | { kind: "failed"; message: string };

// No bill card at all (no number, or none matched): look for related bills instead.
const needsRelated = (r: PipelineResult) => r.state === "empty" || (r.state === "results" && r.cards.length === 0);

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
  const read = async (samePage?: Page) => {
    currentPage.current = null;
    setView({ kind: "reading" });
    const since = Date.now();
    try {
      await timed("start Firebase", startFirebase);
      const page = samePage ?? (await timed("read page", readActivePage));
      const result = await timed("pipeline", () => runPipeline(page, { checkCandidates, checkTitleFits, lookupBill, online: navigator.onLine, now: new Date() }));
      // Stories with no bill number: the related search waits for the reader's click (NoNumberPrompt).
      const related = null;
      const sent = (await ledger.list()).filter((r) => r.at >= since && r.where !== "on-device").map((r) => r.sent);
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
      setView({ kind: "done", page, result, related, sent, saved });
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
    const more = (await ledger.list()).filter((r) => r.at >= since && r.where !== "on-device").map((r) => r.sent);
    setView((v) => (v.kind === "done" && v.page === page ? { ...v, related, sent: [...v.sent, ...more] } : v));
  };

  const modelReady = status === "available";

  return (
    <div className="flex min-h-screen flex-col bg-[#F6F7F9] text-[#101828]">
      <header className="flex items-center justify-between gap-2 border-b border-[#E4E7EC] bg-white px-5 py-4">
        <div className="flex items-center gap-3">
          <h1 className="font-semibold text-lg">Sidebar</h1>
          <button type="button" onClick={() => void chrome.tabs.create({ url: chrome.runtime.getURL("docket.html") })} className="min-h-11 text-sm font-medium text-[#1F4FD8] underline">
            Open my docket
          </button>
          <button type="button" onClick={() => void openOnTheWeb().catch((error: unknown) => console.error("Open on the web failed", error))} className="min-h-11 text-sm font-medium text-[#1F4FD8] underline">
            Open on the web
          </button>
        </div>
        <ModelStatusChip status={status} />
      </header>

      <main className="flex flex-1 flex-col gap-3.5 p-5">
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

        {modelReady && view.kind !== "reading" && (
          <Button className="min-h-11" onPress={() => void read()}>Read this article</Button>
        )}

        {view.kind === "reading" && (
          <div className="flex flex-col gap-3" aria-busy="true">
            <p className="text-sm text-[#344054]">Reading this article on your device…</p>
            <div className="flex flex-col gap-3 rounded-xl border border-[#E4E7EC] bg-white p-4">
              <Skeleton className="h-5 w-2/5 rounded-md" />
              <Skeleton className="h-3.5 w-3/4 rounded-md" />
              <Skeleton className="h-3 w-full rounded-md" />
              <Skeleton className="h-3 w-11/12 rounded-md" />
            </div>
          </div>
        )}

        {view.kind === "failed" && <Message title="Sidebar could not read this page" body={view.message} />}

        {view.kind === "done" && (
          <Results result={view.result} related={view.related} saved={view.saved} onRetry={() => void read(view.page)} onLookForRelated={() => void lookForRelated()} />
        )}

        {view.kind === "done" && (
          <p className="mt-auto border-t border-[#E4E7EC] pt-3 text-xs leading-relaxed text-[#475467]">
            {view.sent.length === 0 ? "Nothing was sent from this page." : `Sent from this page: ${view.sent.join(" ")}`} Article text sent: none.{" "}
            <button type="button" onClick={() => void chrome.tabs.create({ url: chrome.runtime.getURL("ledger.html") })} className="text-[#1F4FD8] underline">
              View privacy ledger
            </button>
          </p>
        )}
      </main>
    </div>
  );
}

function Results({ result, related, saved, onRetry, onLookForRelated }: {
  result: PipelineResult;
  related: RelatedResult | "searching" | null;
  saved: Set<string>;
  onRetry: () => void;
  onLookForRelated: () => void;
}) {
  if (related === null && needsRelated(result) && navigator.onLine) return <NoNumberPrompt onSearch={onLookForRelated} />;
  if (related === "searching")
    return (
      <div className="flex flex-col gap-3" aria-busy="true">
        <p className="text-sm text-[#344054]">Looking for related bills…</p>
        <div className="flex flex-col gap-3 rounded-xl border border-[#E4E7EC] bg-white p-4">
          <Skeleton className="h-5 w-2/5 rounded-md" />
          <Skeleton className="h-3.5 w-3/4 rounded-md" />
          <Skeleton className="h-3 w-full rounded-md" />
        </div>
      </div>
    );
  if (related?.state === "related") return <RelatedBills picks={related.picks} judged={related.judged} />;
  if (related?.state === "none") {
    const body = {
      "not-searched": "Sidebar could not tell which legislature this story is about, so it searched nothing.",
      "nothing-found": "The official records returned no bill on this story's subject.",
      "none-matched": `Sidebar checked ${related.judged} official ${related.judged === 1 ? "bill" : "bills"} on your device. None clearly matched this story's subject.`,
    }[related.reason];
    return <Message title="No pending legislation found for this story" body={body} />;
  }
  if (related?.state === "error")
    return (
      <Message title="Could not search the official records" body="This story does not cite a bill number, and the search for related bills did not finish. Your article was not sent anywhere.">
        <button type="button" onClick={onLookForRelated} className="min-h-11 self-start rounded-lg border border-[#D0D5DD] px-4 text-sm font-semibold">Retry</button>
      </Message>
    );
  if (result.state === "unreadable") return <Message title="Sidebar could not read this page" body="Select the text and try again." />;
  if (result.state === "empty") return <Message title="No bill number found in this story" body="Sidebar read this article on your device and did not find a bill cited by number." />;
  if (result.state === "offline")
    return (
      <Message
        title="You are offline"
        body={`Sidebar read this article on your device. It found ${result.found.length === 0 ? "no bill numbers" : result.found.join(", ")}. Status lookups will work when you reconnect.`}
      />
    );
  if (result.cards.length === 0) return <Message title="No bill number found in this story" body="Sidebar found possible bill numbers but could not match any to an official record, so none is shown." />;
  return (
    <div className="flex flex-col gap-3">
      <p className="text-[13px] font-semibold">{result.cards.length === 1 ? "1 bill found in this article" : `${result.cards.length} bills found in this article`}</p>
      {result.cards.map((card) =>
        card.kind === "card" ? (
          <BillCard key={card.record.billId} result={card} saved={saved.has(card.record.billId)} onSave={async () => saveBill(db, await ensureSignedIn(), card.record, ledger)} />
        ) : <LookupErrorCard key={card.billId} label={card.label} onRetry={onRetry} />,
      )}
    </div>
  );
}
