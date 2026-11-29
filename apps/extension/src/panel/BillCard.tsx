import { useEffect, useState } from "react";
import { Button, Card } from "@heroui/react";
import { cloudReason, getModelStatus, OnDeviceUnavailableError, summarizeOfficial, summarizeOfficialHybrid, TooLongError } from "@sidebar/ai";
import { contextParagraph, longDate, referralCommittee, stageLabel, whereLabel, type SummaryLanguage } from "@sidebar/core";
import { Badge, chromeStorageConsent, decideSummary, useOptimisticSave } from "@sidebar/ui";
import type { CardResult } from "./pipeline";


// Card summary: on the device when it can; in the cloud only if the reader chose "always" for public
// summaries (the consent card lives on the Details page, so the card keeps one primary action).
function useCardSummary(text: string | null, label: string, language: SummaryLanguage): { text: string; where: "on-device" | "cloud" } | null {
  const [summary, setSummary] = useState<{ text: string; where: "on-device" | "cloud" } | null>(null);
  useEffect(() => {
    if (!text) return;
    let live = true;
    void (async () => {
      try {
        const reason = cloudReason({ textLength: text.length, modelStatus: await getModelStatus() });
        const decision = decideSummary({ reason, consent: await chromeStorageConsent().get() });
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
    })();
    return () => {
      live = false;
    };
  }, [text, label, language]);
  return summary;
}

export function BillCard({ result, saved, onSave }: { result: Extract<CardResult, { kind: "card" }>; saved: boolean; onSave: () => Promise<void> }) {
  const { record, stage, assumed } = result;
  const summary = useCardSummary(record.summaryText, record.displayNumber, result.language);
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
  return (
    <Card>
      <Card.Header>
        <div className="flex items-baseline justify-between gap-2">
          <Card.Title className="text-xl font-semibold">{record.displayNumber}</Card.Title>
          <span className="text-xs text-[#475467]">{whereLabel(record)}</span>
        </div>
        <Card.Description className="text-[15px] font-semibold text-[#101828]">{record.shortTitle ?? record.title}</Card.Description>
      </Card.Header>
      <Card.Content className="flex flex-col gap-3">
        <dl className="grid grid-cols-2 gap-2.5 text-[13px]">
          <div>
            <dt className="text-xs text-[#475467]">Stage</dt>
            <dd className="font-medium">{stageLabel(record, stage)}{record.sessionEnded && stage.outcome === null ? " · Session ended" : ""}</dd>
          </div>
          <div>
            <dt className="text-xs text-[#475467]">Last action</dt>
            <dd className="font-medium">{record.latestAction ? longDate(record.latestAction.date) : "Not listed"}</dd>
            {record.latestAction && <dd className="text-[13px] font-normal text-[#344054]">{record.latestAction.text}</dd>}
          </div>
          {committee && (
            <div className="col-span-2">
              <dt className="text-xs text-[#475467]">Referred to</dt>
              <dd className="font-medium">{committee}</dd>
            </div>
          )}
          <div className="col-span-2">
            <dt className="text-xs text-[#475467]">Sponsor</dt>
            <dd className="font-medium">
              {record.sponsor ? [record.sponsor.name, record.sponsor.party, record.sponsor.state].filter(Boolean).join(", ") : "Not listed in the official record"}
            </dd>
          </div>
        </dl>
        {result.quote && (
          <figure className="flex flex-col gap-1">
            <figcaption className="text-xs text-[#475467]">Found in this story</figcaption>
            <blockquote className="border-l-2 border-[#D0D5DD] pl-3 text-[13px] text-[#344054]">{result.quote}</blockquote>
          </figure>
        )}
        {summary && (
          <div className="flex flex-col gap-1.5">
            <p className="text-sm leading-relaxed text-[#344054]">{summary.text}</p>
            <Badge kind={summary.where === "cloud" ? "cloud" : "on-device"} />
          </div>
        )}
        {assumed && <p className="text-xs text-[#475467]">The story did not say which Congress or session; Sidebar matched it by date. Check the official record.</p>}
      </Card.Content>
      <Card.Footer className="flex flex-col gap-2">
        <div className="flex flex-wrap items-center justify-between gap-x-4">
          <Badge kind="lookup" />
          <span className="flex gap-4">
            <button type="button" onClick={() => void chrome.tabs.create({ url: chrome.runtime.getURL(`bill.html?id=${encodeURIComponent(record.billId)}`) })} className="min-h-11 text-sm font-medium text-[#1F4FD8] underline">
              Details
            </button>
            <a href={record.officialUrl} target="_blank" rel="noreferrer" className="inline-flex min-h-11 items-center text-sm font-medium text-[#1F4FD8] underline">
              Official record
            </a>
            <button type="button" onClick={() => void copy()} className="min-h-11 text-sm font-medium text-[#1F4FD8] underline">
              Copy context
            </button>
          </span>
        </div>
        {copied && <p role="status" className="text-xs text-[#475467]">{copied}</p>}
        <Button className="min-h-11 w-full" isDisabled={save.state === "saved"} onPress={() => void save.save()}>
          {save.state === "saved" ? "Saved" : "Save to docket"}
        </Button>
        {save.message && <p role="status" className="text-xs text-[#475467]">{save.message}</p>}
      </Card.Footer>
    </Card>
  );
}

export function LookupErrorCard({ label, onRetry }: { label: string; onRetry: () => void }) {
  return (
    <Card>
      <Card.Header>
        <Card.Title>{label}</Card.Title>
        <Card.Description>Could not reach the official record. Your article was not sent anywhere.</Card.Description>
      </Card.Header>
      <Card.Footer>
        <button type="button" onClick={onRetry} className="min-h-11 rounded-lg border border-[#D0D5DD] px-4 text-sm font-semibold">
          Retry
        </button>
      </Card.Footer>
    </Card>
  );
}
