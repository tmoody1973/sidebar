import { useEffect, useRef, useState } from "react";
import { Button, Card } from "@heroui/react";
import { cloudReason, getModelStatus, OnDeviceUnavailableError, summarizeOfficial, summarizeOfficialHybrid, TooLongError } from "@sidebar/ai";
import { contextParagraph, longDate, officialSite, referralCommittee, stageBar, stageLabel, whereLabel, type SummaryLanguage } from "@sidebar/core";
import { Badge, chromeStorageAiMode, chromeStorageConsent, decideSummary, useOptimisticSave } from "@sidebar/ui";
import type { CardResult } from "./pipeline";
import { LEDGER_SHOWS } from "./articleRows";
import { StateCard } from "./StateCard";


// Card summary: on the device when it can; in the cloud only if the reader chose "always" for public
// summaries (the consent card lives on the Details page, so the card keeps one primary action).
// `onSettled` runs once the request finishes either way, so the panel can re-read the ledger rows it wrote.
function useCardSummary(text: string | null, label: string, language: SummaryLanguage, onSettled?: () => void): { text: string; where: "on-device" | "cloud" } | null {
  const [summary, setSummary] = useState<{ text: string; where: "on-device" | "cloud" } | null>(null);
  const settled = useRef(onSettled);
  settled.current = onSettled;
  useEffect(() => {
    if (!text) return;
    let live = true;
    void (async () => {
      try {
        const reason = cloudReason({ textLength: text.length, modelStatus: await getModelStatus() });
        const decision = decideSummary({ reason, consent: await chromeStorageConsent().get(), mode: await chromeStorageAiMode().get() });
        if (!live) return; // the card is gone: send nothing (and StrictMode's first mount sends nothing)
        if (decision === "device") {
          const r = await summarizeOfficial({ text, length: "card", language });
          if (live) setSummary(r);
        } else if (decision === "cloud") {
          const r = await summarizeOfficialHybrid({ text, length: "card", label });
          if (live) setSummary(r);
        }
      } catch (error) {
        // Too long, or the on-device model is not ready: show no AI text rather than anything else.
        if (!(error instanceof TooLongError || error instanceof OnDeviceUnavailableError)) console.error("Card summary failed", error);
      }
      settled.current?.(); // also after unmount: the request ran and wrote its ledger row, so the footer must hear about it
    })();
    return () => {
      live = false;
    };
  }, [text, label, language]);
  return summary;
}

export function BillCard({ result, saved, onSave, onSummarySettled }: {
  result: Extract<CardResult, { kind: "card" }>;
  saved: boolean;
  onSave: () => Promise<void>;
  onSummarySettled?: () => void;
}) {
  const { record, stage, assumed } = result;
  const summary = useCardSummary(record.summaryText, record.displayNumber, result.language, onSummarySettled);
  const save = useOptimisticSave(onSave, saved);
  const committee = referralCommittee(record.actions);
  const [copied, setCopied] = useState<string | null>(null);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(contextParagraph(record, stage));
      setCopied("Copied. It has only facts from the official record.");
    } catch {
      setCopied("Could not copy. Try again.");
    }
  };
  const bar = stageBar(record, stage);
  const linkClass = "min-h-11 px-0 text-xs font-normal text-[#1F4FD8] underline";
  return (
    <Card className="gap-3 rounded-xl border border-[#E4E7EC] bg-white p-4 shadow-none">
      <div className="flex flex-wrap items-baseline justify-between gap-x-2 gap-y-1">
        <h2 className="font-display text-xl font-semibold text-[#101828]">{record.displayNumber}</h2>
        <span className="text-xs text-[#475467]">{whereLabel(record)}</span>
      </div>
      <p className="text-[15px] font-semibold leading-[1.35] text-[#101828]">{record.shortTitle ?? record.title}</p>
      <div role="img" aria-label={bar.label} className="flex gap-1">
        {Array.from({ length: bar.total }, (_, i) => (
          <span key={i} className={`h-1.5 flex-1 rounded-[3px] ${i < bar.filled ? "bg-[#1F4FD8]" : "bg-[#D0D5DD]"}`} />
        ))}
      </div>
      <dl className="grid grid-cols-2 gap-2.5 text-[13px] text-[#101828]">
        <div>
          <dt className="text-xs text-[#475467]">Stage</dt>
          <dd className="font-medium">{stageLabel(record, stage)}{record.sessionEnded && stage.outcome === null ? " · Session ended" : ""}</dd>
        </div>
        <div>
          <dt className="text-xs text-[#475467]">Last action</dt>
          <dd className="font-medium">{record.latestAction ? longDate(record.latestAction.date) : "Not listed"}</dd>
        </div>
        <div>
          <dt className="text-xs text-[#475467]">Sponsor</dt>
          <dd className="font-medium">{record.sponsor?.name ?? "Not listed"}</dd>
        </div>
        <div>
          <dt className="text-xs text-[#475467]">Cosponsors</dt>
          <dd className="font-medium">{record.cosponsorCount ?? "Not listed"}</dd>
        </div>
      </dl>
      {record.latestAction && <p className="text-[13px] text-[#344054]">{record.latestAction.text}</p>}
      {committee && (
        <dl>
          <dt className="text-xs text-[#475467]">Referred to</dt>
          <dd className="text-[13px] font-medium text-[#101828]">{committee}</dd>
        </dl>
      )}
      {result.quote && (
        <figure className="flex flex-col gap-1">
          <figcaption className="text-xs text-[#475467]">Found in this story</figcaption>
          <blockquote className="border-l-2 border-[#D0D5DD] pl-3 text-[13px] text-[#344054]">{result.quote}</blockquote>
        </figure>
      )}
      {summary && <p className="text-sm leading-normal text-[#344054]">{summary.text}</p>}
      {assumed && <p className="text-xs text-[#475467]">Sidebar matched this bill by the story’s date. Check the official record.</p>}
      <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1">
        <Badge kind={summary ? (summary.where === "cloud" ? "cloud" : "on-device") : "lookup"} />
        <span className="flex flex-wrap gap-x-4">
          <Button variant="ghost" className={linkClass} onPress={() => void copy()}>
            Copy context
          </Button>
          <a href={record.officialUrl} target="_blank" rel="noreferrer" className={`${linkClass} inline-flex items-center`}>
            Official record
          </a>
        </span>
      </div>
      {copied && <p role="status" className="text-xs text-[#475467]">{copied}</p>}
      <div className="flex gap-2">
        <Button variant="primary" className="h-11 min-h-11 flex-1 rounded-lg text-sm font-semibold" isDisabled={save.state === "saved"} onPress={() => void save.save()}>
          {save.state === "saved" ? "Saved" : "Save to docket"}
        </Button>
        <Button variant="ghost" className="h-11 min-h-11 px-3 text-sm font-medium text-[#1F4FD8] underline" onPress={() => void chrome.tabs.create({ url: chrome.runtime.getURL(`bill.html?id=${encodeURIComponent(record.billId)}`) })}>
          Details
        </Button>
      </div>
      {save.message && <p role="status" className="text-xs text-[#475467]">{save.message}</p>}
    </Card>
  );
}

// articleSent: the article was read in the cloud with the reader's approval, so "not sent anywhere" would be false.
export function LookupErrorCard({ billId, label, articleSent = false, onRetry }: { billId: string; label: string; articleSent?: boolean; onRetry: () => void }) {
  const site = officialSite(billId);
  return (
    <StateCard
      title="Could not reach the official record"
      body={`Sidebar found ${label} in this story, but ${site?.source ?? "the official record"} did not respond. ${articleSent ? LEDGER_SHOWS : "Your article was not sent anywhere."}`}
      primary={{ label: "Retry", onPress: onRetry }}
      secondary={site ? { label: `Open ${site.siteName}`, href: site.url } : undefined}
    />
  );
}
