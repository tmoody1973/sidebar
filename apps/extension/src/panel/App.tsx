import { useCallback, useEffect, useRef, useState } from "react";
import { Button } from "@heroui/react";
import { finishCloudStep, getModelStatus, OnDeviceUnavailableError, prepareModel, warmUp, type CloudApproval, type ModelStatus } from "@sidebar/ai";
import { findBillCandidates, MEMBERS_US, sentSummary, timed, type LedgerRow } from "@sidebar/core";
import { BrandMark, listDocket, ModelStatusChip } from "@sidebar/ui";
import { createWatch, db, ensureSignedIn, ledger, openOnTheWeb, startFirebase } from "../firebase";
import { ArticleCloudConsent } from "./ArticleCloudConsent";
import { FootLine, isNoModel, noModelScreen, type CloudOffer } from "./NoModelStates";
import { SECONDARY_COLOURS, StateCard } from "./StateCard";
import { MIN_TEXT, runPipeline, type Page, type PipelineResult } from "./pipeline";
import { findRelated, PLACES, type Place, type RelatedResult, type Stage } from "./related";
import { articleTextSent, Reading, Results, resultsHavePrimary, type RelatedShown, type Via } from "./Results";
import { activeTabUrl, readActivePage } from "./readPage";
import { articleKey, LEDGER_SHOWS, NOTHING_SENT, sentNothing, type ArticleKey } from "./articleRows";
import { useArticleWork } from "./articleWork";
import { useOnReconnect } from "./useOnReconnect";
import { SettingsCard, useCloudSettings } from "./Settings";
import { HighlightLegend } from "./HighlightLegend";
import { WatchTopic } from "./WatchTopic";
import { useHighlights } from "./useHighlights";

export { Reading, Results, resultsHavePrimary } from "./Results";

// article: the key of the article a view is about. What was sent for it lives in the panel's per-article rows
// (articleRows.ts), never in the view, so every card and the footer read one source. A view that follows work for an
// article is set only after runForArticle (articleWork.ts) has returned or thrown, which is after it recorded the rows.
export type View =
  | { kind: "idle" }
  | { kind: "reading"; via: Via }
  // places: where the last related search looked (Retry searches them again); both until the reader searches.
  | { kind: "done"; page: Page; article: ArticleKey; result: PipelineResult; related: RelatedShown; relatedVia: Via; places: Place[]; saved: Set<string>; via: Via }
  | { kind: "failed"; message: string; article?: ArticleKey }
  // An approved cloud read that could not start (offline at Send) or did not finish.
  | { kind: "cloud-failed"; offline: boolean; article: ArticleKey };

// The consent card on screen. key: a new card per consent, so a latched card is never reused.
// page: the article this consent is for, read when the card opened; Send reads this page, never the active tab again.
// places: for the related step, where the reader chose to search before the card opened; Send searches exactly those.
type Consent = { step: CloudApproval["step"]; key: number; page: Page; places?: Place[] };

const UNREADABLE = "Sidebar could not read this page. Select the text and try again.";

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
  const [waiting, setWaiting] = useState(false);
  // "Wait for download": the article (articleKey) that was in front when it was pressed; null if it could not be told.
  const waitingFor = useRef<ArticleKey | null>(null);
  const [view, setView] = useState<View>({ kind: "idle" });
  const highlightCounts = useHighlights(view); // marks in the article, drawn by the browser; sends nothing
  const [consent, setConsent] = useState<Consent | null>(null);
  // "Watch this topic" was pressed: the confirm card for these words, tied to the page it was pressed on.
  const [watchAsk, setWatchAsk] = useState<{ page: Page; phrases: string[]; places: Place[]; via: Via } | null>(null);
  // What this panel has sent for each article since it opened, and the one way to do work for an article (articleWork.ts).
  const { rowsOf, sentNothing: panelSentNothing, runForArticle, summarySettled } = useArticleWork();
  const [settingsOpen, setSettingsOpen] = useState(false);
  const { mode, modeNote, setMode, consent: storedConsent, consentNote, setConsent: setStoredConsent } = useCloudSettings();
  const settingsButton = useRef<HTMLButtonElement>(null);
  const consentKey = useRef(0);
  // The control that opened the consent card, and whether "Stay on-device" should give focus back (I4).
  const opener = useRef<HTMLElement | null>(null);
  const restoreFocus = useRef(false);
  const mainRef = useRef<HTMLElement>(null);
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
  // With an approval it reads in the cloud: that approval covers this one read and is finished in every path.
  // Everything that can send runs inside runForArticle, which records what was sent before this function sees the result or the error.
  const read = async (samePage?: Page, approval?: CloudApproval) => {
    const via: Via = approval ? "cloud" : "device";
    let article: ArticleKey | undefined;
    currentPage.current = null;
    setView({ kind: "reading", via });
    try {
      const page = samePage ?? (await timed("read page", readActivePage)); // inside the browser; nothing is sent
      const key = (article = articleKey(page));
      const { result, saved } = await runForArticle(key, approval, async (tools) => {
        await timed("start Firebase", startFirebase);
        const result = await timed("pipeline", () => runPipeline(page, { ...tools, online: navigator.onLine, now: new Date() }));
        // The offline card promises lookups on reconnect, which would be a second cloud read without a click: report it as unfinished.
        if (approval && result.state === "offline") throw new Error("The network went away during the cloud read");
        const hasCards = navigator.onLine && result.state === "results" && result.cards.some((c) => c.kind === "card");
        let saved = new Set<string>();
        if (hasCards) {
          try {
            saved = new Set((await listDocket(db, await ensureSignedIn(), ledger)).map((e) => e.billId));
          } catch (error) {
            console.error("Could not check saved bills", error); // the cards still show; Save may say "Could not save"
          }
        }
        return { result, saved };
      });
      currentPage.current = page;
      // Stories with no bill number: the related search waits for the reader's click (NoNumberPrompt).
      setView({ kind: "done", page, article: key, result, related: null, relatedVia: "device", places: [...PLACES], saved, via });
    } catch (error) {
      // Either the tab could not be read (no article, nothing sent) or the work failed, and then its rows are already recorded.
      if (approval && article !== undefined) {
        console.error("The cloud read did not finish", error);
        setView({ kind: "cloud-failed", offline: false, article });
      } else if (error instanceof OnDeviceUnavailableError) {
        setStatus(error.status);
        setView({ kind: "idle" });
      } else {
        console.error("Reading the article failed", error);
        setView({ kind: "failed", message: UNREADABLE, ...(article !== undefined && { article }) });
      }
    } finally {
      if (approval) finishCloudStep(approval);
    }
  };

  // Runs only when the reader presses "Look for related bills": this is the first time anything about the story leaves the device.
  // With an approval, the topic and the judging go to the cloud for this one search; the approval is finished in every path.
  // places: where to search; none (Retry) means the places of the last search, kept on the view.
  const lookForRelated = async (places?: Place[], approval?: CloudApproval) => {
    try {
      if (view.kind !== "done" || currentPage.current !== view.page) return;
      const { page, article } = view;
      const chosen = places ?? view.places;
      if (approval && !navigator.onLine) {
        setView({ ...view, places: chosen, related: { state: "error", searched: [], failed: chosen }, relatedVia: "device" }); // nothing was sent; Retry asks again
        return;
      }
      // The first loading line shows from the click, before the model has answered.
      setView({ ...view, places: chosen, related: { state: "searching", stage: { step: "topics" } }, relatedVia: approval ? "cloud" : "device" });
      // A stage reported after the reader moved on (another article, another view, the search over) changes nothing.
      const onStage = (stage: Stage) =>
        setView((v) => (v.kind === "done" && v.page === page && v.related?.state === "searching" ? { ...v, related: { state: "searching", stage } } : v));
      let related: RelatedResult;
      try {
        related = await runForArticle(article, approval, (tools) => findRelated(page, { members: MEMBERS_US, ...tools }, chosen, onStage));
      } catch (error) {
        // What the search sent before it failed is already recorded (runForArticle).
        if (!approval && error instanceof OnDeviceUnavailableError) {
          setStatus(error.status);
          setView({ kind: "idle" });
          return;
        }
        console.error("Finding related bills failed", error);
        related = { state: "error", searched: [], failed: chosen };
      }
      setView((v) => (v.kind === "done" && v.page === page ? { ...v, related } : v));
    } finally {
      if (approval) finishCloudStep(approval);
    }
  };

  // The offline card promises "Status lookups will run when you reconnect": read the same page again when the network returns.
  // A running read or a different page means the view is no longer the offline result for the current page, so the hook is inactive.
  // Device reads only: a cloud read is never repeated without a new click (a cloud read never ends "offline", see read()).
  useOnReconnect(view.kind === "done" && view.via === "device" && view.result.state === "offline" && currentPage.current === view.page, () => {
    if (view.kind === "done") void read(view.page);
  });

  const modelReady = status === "available";
  const noModel = isNoModel(status);
  // Decision 1: offered only with no model, AI mode On-device first and saved consent not "never", both read from the store
  // (a setting not read yet, or unreadable, offers nothing). On-device only wins when both settings say no.
  const cloudOffer: CloudOffer =
    mode === "device-only" ? "device-only" : storedConsent === "never" ? "never" : mode === null || storedConsent === null ? "off" : "offered";
  const cloudOffered = noModel && cloudOffer === "offered";
  const openConsent = (step: Consent["step"], page: Consent["page"], places?: Place[]) => {
    if (!cloudOffered) return;
    const active = document.activeElement;
    opener.current = active instanceof HTMLElement && active.matches("button, a[href]") ? active : null;
    setConsent({ step, key: ++consentKey.current, page, ...(places && { places }) });
  };
  // After "Stay on-device": back to the control that opened the card if it is still there, else the one with its name
  // (the card replaced it, so it was drawn again), else the first control in main.
  useEffect(() => {
    if (consent || !restoreFocus.current) return;
    restoreFocus.current = false;
    const was = opener.current;
    const controls = [...(mainRef.current?.querySelectorAll<HTMLElement>("button, a[href]") ?? [])];
    const target = (was?.isConnected ? was : undefined) ?? (was ? controls.find((c) => c.textContent === was.textContent) : undefined) ?? controls[0];
    target?.focus();
  }, [consent]);
  // The read card names the article it is for, so the open tab is read now (inside the browser; nothing is sent).
  // A tab that cannot be read gets no card: the unreadable-page state, exactly as on the device.
  const openReadConsent = async (samePage?: Page) => {
    if (!cloudOffered) return;
    let page = samePage;
    if (!page) {
      try {
        page = await timed("read page", readActivePage);
      } catch (error) {
        console.error("Could not read the page for the cloud consent", error);
        currentPage.current = null;
        setView({ kind: "failed", message: UNREADABLE });
        return;
      }
      // A page the pipeline would call unreadable gets no card either: there is nothing to approve.
      if (page.text.trim().length < MIN_TEXT) {
        currentPage.current = null;
        setView({ kind: "failed", message: UNREADABLE, article: articleKey(page) });
        return;
      }
    }
    // No bill number in the text: the pipeline stops before any model call, so there is nothing to approve. It runs as
    // a read with no approval (no cloud reader) and shows the no-number result; the related step asks with its own card.
    if (findBillCandidates(page.text).length === 0) return read(page);
    openConsent("read", page);
  };
  // Decision 7: the model arrived, or the cloud was turned off, while a card was open: close it; nothing was minted.
  // With no model either, an error view (a cloud read that did not finish, a page that could not be read) has no way
  // forward: back to the no-model card.
  useEffect(() => {
    if (cloudOffered) return;
    if (consent) setConsent(null);
    if (noModel && (view.kind === "cloud-failed" || view.kind === "failed")) setView({ kind: "idle" });
  }, [cloudOffered, consent, noModel, view.kind]);

  // "Wait for download": the card promises to read this article when the download finishes, so do it then, on the device,
  // and only if it is still the article in front (checked by URL first, then on the page read). Otherwise nothing is
  // read: the idle state's "Read this article" is there for whatever tab is open now.
  const wait = () => {
    setWaiting(true);
    waitingFor.current = null;
    activeTabUrl()
      .then((url) => (waitingFor.current = url ? articleKey({ title: "", url }) : null))
      .catch((error: unknown) => console.error("Could not tell which tab is open", error));
  };
  const readIfStillInFront = async (key: ArticleKey | null) => {
    try {
      const url = await activeTabUrl();
      if (key === null || !url || articleKey({ title: "", url }) !== key) return;
      let page: Awaited<ReturnType<typeof readActivePage>>;
      try {
        page = await readActivePage(); // inside the browser; nothing is sent
      } catch (error) {
        // The card promised to read this article, and it is still in front: say that it could not be read.
        console.error("Could not read the article the download was waited for", error);
        setView({ kind: "failed", message: UNREADABLE });
        return;
      }
      if (articleKey(page) === key) await read(page);
    } catch (error) {
      console.error("Could not tell which tab is open", error);
    }
  };
  useEffect(() => {
    if (!waiting) return;
    if (status === "available") {
      setWaiting(false);
      if (view.kind === "idle") void readIfStillInFront(waitingFor.current);
    } else if (status !== "downloading" && status !== "preparing") setWaiting(false);
  }, [status, waiting]); // reacts to the status only; read and view are this render's

  // Offline at the moment of Send: finish the approval at once and send nothing (decision 10).
  const sendRead = (approval: CloudApproval, page: Page) => {
    setConsent(null);
    setWaiting(false);
    if (!navigator.onLine) {
      finishCloudStep(approval);
      // Nothing is sent now; the card and the footer still say what this article sent before (its rows, read again).
      const article = articleKey(page);
      void runForArticle(article, undefined, async () => {}).then(() => setView({ kind: "cloud-failed", offline: true, article }));
      return;
    }
    void read(page, approval);
  };

  const busy = view.kind === "reading" || (view.kind === "done" && view.related?.state === "searching");
  const card = cloudOffered ? consent : null;
  // The top button is filled unless the results area shows its own filled button (each screen has one).
  // Neither the on-device model nor the cloud: a related search cannot run, so it is not offered.
  const canSearch = modelReady || cloudOffered;
  const topIsSecondary = view.kind === "done" && resultsHavePrimary(view.result, view.related, navigator.onLine, canSearch);
  const retryCloud = (label: string) => (cloudOffered ? { label, onPress: () => void openReadConsent() } : undefined);
  // The article the screen is about: the open consent card's, else the view's. Its rows feed the cards and the footer.
  const shownArticle = card ? articleKey(card.page) : view.kind === "done" || view.kind === "cloud-failed" || view.kind === "failed" ? view.article : undefined;
  const shownRows = rowsOf(shownArticle);
  // The no-model screen (no consent card, nothing else shown): its card goes at the top, its foot line above the footer.
  const noModelShown =
    !card && isNoModel(status) && view.kind === "idle"
      ? noModelScreen({ status, progress, cloud: cloudOffer, waiting, nothingSent: panelSentNothing, onGetModel: () => void getModel(), onWait: wait, onUseCloud: () => void openReadConsent() })
      : null;

  return (
    <div className="flex min-h-screen flex-col bg-[#F6F7F9] text-[#101828]">
      <header className="flex items-center justify-between gap-2 border-b border-[#E4E7EC] bg-white px-5 py-4">
        <h1 className="flex items-center gap-2 font-display text-[18px] font-semibold"><BrandMark />Sidebar</h1>
        <ModelStatusChip status={status} />
      </header>

      <main ref={mainRef} className="flex flex-1 flex-col gap-3.5 px-5 py-4">
        {card ? (
          // One screen at a time: the consent card replaces the state card, the results or the error while it is open.
          <ArticleCloudConsent
            key={card.key} step={card.step} article={card.page}
            onStay={() => {
              restoreFocus.current = true;
              setConsent(null);
            }}
            onSend={(approval) => {
              if (card.step === "read") return sendRead(approval, card.page);
              setConsent(null);
              void lookForRelated(card.places, approval);
            }}
          />
        ) : (
          <>
            {noModelShown && <StateCard {...noModelShown.card} />}

            {modelReady && !busy && <TopButton label="Read this article" secondary={topIsSecondary} onPress={() => void read()} />}
            {/* After a result (no model now, so a cloud read or one that needed no model), or a page the cloud consent could not
                read: try the cloud on the tab open now. */}
            {cloudOffered && !busy && (view.kind === "done" || view.kind === "failed") && (
              <TopButton label="Use cloud for this article" secondary={topIsSecondary} onPress={() => void openReadConsent()} />
            )}

            {view.kind === "reading" && <Reading label={view.via === "cloud" ? "Reading this article with the cloud model…" : "Reading this article on your device…"} />}

            {view.kind === "failed" && <Message title="Sidebar could not read this page" body={view.message} />}

            {view.kind === "cloud-failed" &&
              (view.offline ? (
                <StateCard title="You are offline" body={`The cloud model needs a connection, and the on-device model is not ready on this computer. ${sentNothing(shownRows) ? NOTHING_SENT : "Nothing more has been sent."}`} primary={retryCloud("Retry")} />
              ) : (
                <StateCard title="The cloud read did not finish" body={`Sidebar could not finish reading this article with the cloud model. ${LEDGER_SHOWS}`} primary={retryCloud("Try again")} />
              ))}

            {view.kind === "done" && (
              <Results
                result={view.result} related={view.related} saved={view.saved} canSearch={canSearch}
                articleSent={articleTextSent(shownRows)} nothingSent={sentNothing(shownRows)}
                searchVia={view.related === null || view.related.state === "searching" ? (cloudOffered ? "cloud" : "device") : view.relatedVia}
                // Decision 4b: re-reading a cloud read asks again; with the model or without the cloud, it is a device read.
                onRetry={() => (view.via === "cloud" && cloudOffered ? void openReadConsent(view.page) : void read(view.page))}
                places={view.places}
                onWatch={async ({ phrases, places }) => setWatchAsk({ page: view.page, phrases, places, via: view.relatedVia })}
                onLookForRelated={(places) => {
                  if (!cloudOffered) return void lookForRelated(places);
                  // Kept on the view now, so the prompt comes back with them after "Stay on-device".
                  const chosen = places ?? view.places;
                  setView((v) => (v.kind === "done" && v.page === view.page ? { ...v, places: chosen } : v));
                  openConsent("related", view.page, chosen);
                }}
                onSummarySettled={() => void summarySettled(view.article)}
              />
            )}
            {view.kind === "done" && watchAsk?.page === view.page && (
              <WatchTopic
                key={watchAsk.phrases.join("|")} keywords={watchAsk.phrases} places={watchAsk.places} chosenBy={watchAsk.via}
                create={createWatch} watchesHref={globalThis.chrome?.runtime?.getURL?.("watches.html") ?? "watches.html"} onClose={() => setWatchAsk(null)}
              />
            )}
          </>
        )}

        {settingsOpen && (
          <SettingsCard
            mode={mode} modeNote={modeNote} consent={storedConsent} consentNote={consentNote} onMode={setMode} onConsent={setStoredConsent}
            onDone={() => {
              setSettingsOpen(false);
              settingsButton.current?.focus();
            }}
          />
        )}

        {/* The one element that takes the free space: the foot line (mockups/States.dc.html) sits directly on the footer. */}
        <div className="mt-auto flex flex-col gap-3.5">
          <HighlightLegend counts={highlightCounts} />
          {noModelShown?.footLine && <FootLine text={noModelShown.footLine} />}
          <PanelFooter
            rows={shownRows} searching={view.kind === "done" && view.related?.state === "searching"}
            settingsOpen={settingsOpen} onSettings={() => setSettingsOpen((open) => !open)} settingsButton={settingsButton}
          />
        </div>
      </main>
    </div>
  );
}

function TopButton({ label, secondary, onPress }: { label: string; secondary: boolean; onPress: () => void }) {
  return (
    <Button variant={secondary ? "secondary" : "primary"} className={`min-h-11 rounded-lg text-sm font-semibold${secondary ? ` ${SECONDARY_COLOURS}` : ""}`} onPress={onPress}>
      {label}
    </Button>
  );
}

const FOOTER_LINK = "inline-flex min-h-11 items-center text-xs text-[#1F4FD8] underline";

// What left the device from this page (code builds the sentence from the ledger), then the ledger link.
// While a related search runs its ledger row is still being written, so the sentence waits.
export function PanelFooter({ rows = null, searching = false, settingsOpen = false, onSettings, settingsButton }: {
  rows?: readonly LedgerRow[] | null;
  searching?: boolean;
  settingsOpen?: boolean;
  onSettings?: () => void;
  settingsButton?: React.Ref<HTMLButtonElement>;
}) {
  // Inline in the sentence (plain link); a 44 px control on the links line.
  const ledger = (className: string) => (
    <button type="button" onClick={() => void chrome.tabs.create({ url: chrome.runtime.getURL("ledger.html") })} className={className}>
      View privacy ledger
    </button>
  );
  return (
    <footer role="contentinfo" className="flex flex-col border-t border-[#E4E7EC] pt-3 text-xs leading-normal text-[#475467]">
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
        {onSettings && (
          <button type="button" ref={settingsButton} aria-expanded={settingsOpen} onClick={onSettings} className={FOOTER_LINK}>
            Settings
          </button>
        )}
        {!rows && ledger(FOOTER_LINK)}
      </div>
    </footer>
  );
}
