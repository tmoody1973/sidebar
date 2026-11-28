import { useEffect, useState } from "react";
import { Button, Card } from "@heroui/react";
import { OnDeviceUnavailableError, summarizeOfficial, TooLongError } from "@sidebar/ai";
import { stageLabel, whereLabel } from "@sidebar/core";
import { Badge, useOptimisticSave } from "@sidebar/ui";
import type { CardResult } from "./pipeline";

const longDate = (iso: string) =>
  new Date(`${iso}T12:00:00Z`).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });

function useCardSummary(text: string | null): string | null {
  const [summary, setSummary] = useState<string | null>(null);
  useEffect(() => {
    if (!text) return;
    let live = true;
    summarizeOfficial({ text, length: "card" })
      .then((r) => live && setSummary(r.text))
      .catch((error: unknown) => {
        // Too long, or the on-device model is not ready: show no AI text rather than anything else.
        if (!(error instanceof TooLongError || error instanceof OnDeviceUnavailableError)) console.error("Card summary failed", error);
      });
    return () => {
      live = false;
    };
  }, [text]);
  return summary;
}

export function BillCard({ result, saved, onSave }: { result: Extract<CardResult, { kind: "card" }>; saved: boolean; onSave: () => Promise<void> }) {
  const { record, stage, assumed } = result;
  const summary = useCardSummary(record.summaryText);
  const save = useOptimisticSave(onSave, saved);
  return (
    <Card>
      <Card.Header>
        <div className="flex items-baseline justify-between gap-2">
          <Card.Title className="text-xl font-semibold">{record.displayNumber}</Card.Title>
          <span className="text-xs text-[#475467]">{whereLabel(record)}</span>
        </div>
        <Card.Description className="text-[15px] font-semibold text-[#101828]">{record.title}</Card.Description>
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
          </div>
          <div className="col-span-2">
            <dt className="text-xs text-[#475467]">Sponsor</dt>
            <dd className="font-medium">
              {record.sponsor ? [record.sponsor.name, record.sponsor.party, record.sponsor.state].filter(Boolean).join(", ") : "Not listed in the official record"}
            </dd>
          </div>
        </dl>
        {summary && (
          <div className="flex flex-col gap-1.5">
            <p className="text-sm leading-relaxed text-[#344054]">{summary}</p>
            <Badge kind="on-device" />
          </div>
        )}
        {assumed && <p className="text-xs text-[#475467]">The story did not say which Congress or session; Sidebar matched it by date. Check the official record.</p>}
      </Card.Content>
      <Card.Footer className="flex flex-col gap-2">
        <div className="flex items-center justify-between">
          <Badge kind="lookup" />
          <span className="flex gap-4">
            <button type="button" onClick={() => void chrome.tabs.create({ url: chrome.runtime.getURL(`bill.html?id=${encodeURIComponent(record.billId)}`) })} className="min-h-11 text-sm font-medium text-[#1F4FD8] underline">
              Details
            </button>
            <a href={record.officialUrl} target="_blank" rel="noreferrer" className="inline-flex min-h-11 items-center text-sm font-medium text-[#1F4FD8] underline">
              Official record
            </a>
          </span>
        </div>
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
