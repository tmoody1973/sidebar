import { useCallback, useEffect, useState } from "react";
import { Skeleton } from "@heroui/react";
import { stageFromRecord, stageLabel, whereLabel, type BillRecord } from "@sidebar/core";
import { SummaryBlock, type CloudOption } from "./SummaryBlock";
import { Timeline } from "./Timeline";

type Summarize = Parameters<typeof SummaryBlock>[0]["summarize"];
type View = { kind: "loading" } | { kind: "error" } | { kind: "ready"; record: BillRecord };

export interface BillPageProps {
  billId: string;
  lookupBill(billId: string): Promise<BillRecord>;
  summarize: Summarize;
  /** Hybrid step of the summary ladder: cloud summary of the public official summary, after consent. */
  cloud?: CloudOption;
  onLoaded?(record: BillRecord): void;
  docketHref: string;
}

export function BillPage({ billId, lookupBill, summarize, cloud, onLoaded, docketHref }: BillPageProps) {
  const [view, setView] = useState<View>({ kind: "loading" });

  const load = useCallback(async () => {
    setView({ kind: "loading" });
    try {
      const record = await lookupBill(billId);
      setView({ kind: "ready", record });
      onLoaded?.(record);
    } catch (error) {
      console.error("Bill load failed", error);
      setView({ kind: "error" });
    }
  }, [billId, lookupBill, onLoaded]);

  useEffect(() => void load(), [load]);

  return (
    <main className="mx-auto flex max-w-5xl flex-col gap-5 px-6 py-8 text-[#101828]">
      <a href={docketHref} className="inline-flex min-h-11 items-center self-start text-sm text-[#1F4FD8] underline">Back to docket</a>
      {view.kind === "loading" && (
        <div className="flex flex-col gap-3" aria-busy="true">
          <p className="text-sm text-[#344054]">Fetching the official record…</p>
          <Skeleton className="h-9 w-2/3 rounded-lg" />
          <Skeleton className="h-28 w-full rounded-xl" />
        </div>
      )}
      {view.kind === "error" && (
        <section className="flex flex-col gap-2 rounded-xl border border-[#E4E7EC] bg-white p-5">
          <h2 className="font-semibold">Could not reach the official record</h2>
          <p className="text-sm text-[#344054]">Nothing about what you were reading was sent. Check your connection and try again.</p>
          <button type="button" onClick={() => void load()} className="min-h-11 self-start rounded-lg border border-[#D0D5DD] px-4 text-sm font-semibold">Retry</button>
        </section>
      )}
      {view.kind === "ready" && <Ready record={view.record} summarize={summarize} cloud={cloud} />}
    </main>
  );
}

function Ready({ record, summarize, cloud }: { record: BillRecord; summarize: Summarize; cloud?: CloudOption }) {
  const stage = stageFromRecord(record);
  const sponsor = record.sponsor;
  return (
    <>
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex min-w-0 flex-1 flex-col gap-1.5">
          <p className="text-[13px] text-[#475467]">{whereLabel(record)} · {stageLabel(record, stage)}</p>
          <h1 className="text-3xl font-semibold leading-tight">{record.displayNumber} · {record.shortTitle ?? record.title}</h1>
          {record.shortTitle && <p className="text-sm text-[#475467]">Official title: {record.title}</p>}
          <p className="text-sm text-[#344054]">
            Sponsor: {sponsor ? [sponsor.name, sponsor.party, sponsor.state && `${sponsor.state}${sponsor.district ? `-${sponsor.district}` : ""}`].filter(Boolean).join(", ") : "Not listed in the official record"}
            {record.cosponsorCount !== null
              ? ` · ${record.cosponsorCount} ${record.jurisdiction === "us" ? "cosponsor" : "other author"}${record.cosponsorCount === 1 ? "" : "s"}`
              : ""}
          </p>
        </div>
        <a href={record.officialUrl} target="_blank" rel="noreferrer" className="inline-flex min-h-11 items-center rounded-lg bg-[#1F4FD8] px-4 text-sm font-semibold text-white no-underline">
          Official record
        </a>
      </header>
      <Timeline record={record} stage={stage} />
      <SummaryBlock text={record.summaryText} officialUrl={record.officialUrl} summarize={summarize} label={record.displayNumber} cloud={cloud} />
      <p className="text-xs text-[#475467]">Facts on this page come from {record.source === "congress.gov" ? "Congress.gov" : "Open States, which gathers the Wisconsin Legislature's records"}. Check the official text.</p>
    </>
  );
}
