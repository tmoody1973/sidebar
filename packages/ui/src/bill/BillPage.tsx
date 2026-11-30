import { useCallback, useEffect, useState } from "react";
import { Skeleton, Tabs } from "@heroui/react";
import { stageFromRecord, whereLabel, type BillRecord } from "@sidebar/core";
import { sponsorLine } from "./header";
import { HistoryTab } from "./HistoryTab";
import { OverviewTab, type Summarize } from "./OverviewTab";
import { PlannedTab } from "./PlannedTab";
import { ShareMenu } from "./ShareMenu";
import type { CloudOption } from "./SummaryBlock";

type View = { kind: "loading" } | { kind: "not-found" } | { kind: "error" } | { kind: "ready"; record: BillRecord };

const NOT_FOUND_CODE = "functions/not-found";
const TAB_CLASS =
  "h-auto min-h-11 w-auto justify-start rounded-none border-b-[3px] border-transparent px-4 text-sm font-medium text-[#344054] data-[selected=true]:border-[#1F4FD8] data-[selected=true]:font-semibold data-[selected=true]:text-[#163BA6]";
const PANEL_CLASS = "mt-0 p-0";
const TABS = [
  ["overview", "Overview"],
  ["opinion", "Second opinion"],
  ["lobbying", "Lobbying"],
  ["history", "History"],
] as const;

export interface BillPageProps {
  billId: string;
  lookupBill(billId: string): Promise<BillRecord>;
  summarize: Summarize;
  /** Hybrid step of the summary ladder: cloud summary of the public official summary, after consent. */
  cloud?: CloudOption;
  onLoaded?(record: BillRecord): void;
  docketHref: string;
  /** The website's address (origin only). Share copies `${shareOrigin}/bill/${record.billId}`: only the bill ID, from the record. */
  shareOrigin: string;
}

export function BillPage({ billId, lookupBill, summarize, cloud, onLoaded, docketHref, shareOrigin }: BillPageProps) {
  const [view, setView] = useState<View>({ kind: "loading" });

  const load = useCallback(async () => {
    setView({ kind: "loading" });
    try {
      const record = await lookupBill(billId);
      setView({ kind: "ready", record });
      onLoaded?.(record);
    } catch (error) {
      console.error("Bill load failed", error);
      setView({ kind: (error as { code?: string } | null)?.code === NOT_FOUND_CODE ? "not-found" : "error" });
    }
  }, [billId, lookupBill, onLoaded]);

  useEffect(() => void load(), [load]);

  return (
    <div className="flex flex-col gap-5">
      <a href={docketHref} className="inline-flex min-h-11 items-center self-start text-[13px] text-[#1F4FD8] underline">Back to docket</a>
      {view.kind === "loading" && (
        <div className="flex flex-col gap-3" aria-busy="true">
          <p className="text-sm text-[#344054]">Fetching the official record…</p>
          <Skeleton className="h-8 w-2/3 rounded-lg" />
          <Skeleton className="h-11 w-full rounded-lg" />
          <Skeleton className="h-[140px] w-full rounded-xl" />
        </div>
      )}
      {view.kind === "not-found" && (
        <section className="flex flex-col gap-2 rounded-xl border border-[#E4E7EC] bg-white p-5">
          <h2 className="font-semibold">No official record matches this bill</h2>
          <p className="text-sm text-[#344054]">Check the bill number. Nothing about what you were reading was sent.</p>
          <a href={docketHref} className="inline-flex min-h-11 items-center self-start text-sm text-[#1F4FD8] underline">Back to docket</a>
        </section>
      )}
      {view.kind === "error" && (
        <section className="flex flex-col gap-2 rounded-xl border border-[#E4E7EC] bg-white p-5">
          <h2 className="font-semibold">Could not reach the official record</h2>
          <p className="text-sm text-[#344054]">Nothing about what you were reading was sent. Check your connection and try again.</p>
          <button type="button" onClick={() => void load()} className="min-h-11 self-start rounded-lg border border-[#D0D5DD] px-4 text-sm font-semibold">Retry</button>
        </section>
      )}
      {view.kind === "ready" && <Ready record={view.record} summarize={summarize} cloud={cloud} shareOrigin={shareOrigin} />}
    </div>
  );
}

function Ready({ record, summarize, cloud, shareOrigin }: { record: BillRecord; summarize: Summarize; cloud?: CloudOption; shareOrigin: string }) {
  const stage = stageFromRecord(record);
  return (
    <>
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex min-w-0 flex-1 basis-[420px] flex-col gap-1.5">
          <p className="text-[13px] text-[#475467]">{whereLabel(record)}</p>
          <h1 className="font-display text-[32px] font-semibold leading-tight">{record.displayNumber} · {record.shortTitle ?? record.title}</h1>
          {record.shortTitle && <p className="text-sm text-[#475467]">Official title: {record.title}</p>}
          <p className="text-sm text-[#344054]">{sponsorLine(record)}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <ShareMenu record={record} stage={stage} shareHref={`${shareOrigin}/bill/${record.billId}`} />
          <a href={record.officialUrl} target="_blank" rel="noreferrer" className="inline-flex h-11 items-center rounded-lg bg-[#1F4FD8] px-3.5 text-sm font-semibold text-white no-underline">
            Official record
          </a>
        </div>
      </header>
      <Tabs defaultSelectedKey="overview" variant="secondary" className="gap-5">
        <Tabs.ListContainer className="border-b border-[#D9DDE3]">
          <Tabs.List aria-label="Bill sections" className="w-full min-w-0 flex-wrap gap-1">
            {TABS.map(([id, label]) => (
              <Tabs.Tab key={id} id={id} className={TAB_CLASS}>{label}</Tabs.Tab>
            ))}
          </Tabs.List>
        </Tabs.ListContainer>
        {/* Kept mounted so leaving and returning never re-runs the summary or writes another ledger row. */}
        <Tabs.Panel id="overview" shouldForceMount className={`${PANEL_CLASS} data-[inert]:hidden`}>
          <OverviewTab record={record} stage={stage} summarize={summarize} cloud={cloud} />
        </Tabs.Panel>
        <Tabs.Panel id="opinion" className={PANEL_CLASS}><PlannedTab tab="opinion" record={record} /></Tabs.Panel>
        <Tabs.Panel id="lobbying" className={PANEL_CLASS}><PlannedTab tab="lobbying" record={record} /></Tabs.Panel>
        <Tabs.Panel id="history" className={PANEL_CLASS}><HistoryTab record={record} /></Tabs.Panel>
      </Tabs>
      <p className="text-xs text-[#475467]">Facts on this page come from {record.source === "congress.gov" ? "Congress.gov" : "Open States, which gathers the Wisconsin Legislature's records"}. Check the official text.</p>
    </>
  );
}
