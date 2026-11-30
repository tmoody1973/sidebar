import { useCallback, useEffect, useRef, useState } from "react";
import { Skeleton } from "@heroui/react";
import { changedSince, longDate, stageFromRecord, stageLabel, whereLabel, type BillRecord } from "@sidebar/core";
import type { DocketEntry } from "./data";

type Row = { entry: DocketEntry; record: BillRecord | null };
type View = { kind: "loading" } | { kind: "error" } | { kind: "ready"; rows: Row[] };


export interface DocketPageProps {
  loadEntries(): Promise<DocketEntry[]>;
  lookupBill(billId: string): Promise<BillRecord>;
  /** Saves a bill whose official record the page has just looked up (rule 4: never an unverified number). */
  addBill(record: BillRecord): Promise<void>;
  removeBill(billId: string): Promise<void>;
  billHref(billId: string): string;
  now?: () => Date;
}

export function DocketPage({ loadEntries, lookupBill, billHref }: DocketPageProps) {
  const [view, setView] = useState<View>({ kind: "loading" });

  // Only the newest load may update the page; a slower, superseded one (or one after unmount) is dropped.
  const latest = useRef(0);
  const load = useCallback(async () => {
    const mine = ++latest.current;
    setView({ kind: "loading" });
    try {
      const entries = await loadEntries();
      const records = await Promise.allSettled(entries.map((e) => lookupBill(e.billId)));
      if (mine !== latest.current) return;
      setView({ kind: "ready", rows: entries.map((entry, i) => ({ entry, record: records[i]?.status === "fulfilled" ? records[i].value : null })) });
    } catch (error) {
      if (mine !== latest.current) return;
      console.error("Docket load failed", error);
      setView({ kind: "error" });
    }
  }, [loadEntries, lookupBill]);

  useEffect(() => {
    void load();
    return () => {
      latest.current += 1;
    };
  }, [load]);

  return (
    <div className="flex flex-col gap-5">
      <div>
        <h1 className="text-3xl font-semibold">Your docket</h1>
        <p className="mt-1 text-sm text-[#475467]">Bills you saved. Only their bill numbers are stored in your account.</p>
      </div>

      {view.kind === "loading" && (
        <div className="flex flex-col gap-3" aria-busy="true">
          <p className="text-sm text-[#344054]">Checking each saved bill against the official record…</p>
          {[0, 1, 2].map((i) => (
            <Skeleton key={i} className="h-12 w-full rounded-lg" />
          ))}
        </div>
      )}

      {view.kind === "error" && (
        <section className="flex flex-col gap-2 rounded-xl border border-[#E4E7EC] bg-white p-5">
          <h2 className="font-semibold">Could not load your docket</h2>
          <p className="text-sm text-[#344054]">Your saved bills are safe. Check your connection and try again.</p>
          <button type="button" onClick={() => void load()} className="min-h-11 self-start rounded-lg border border-[#D0D5DD] px-4 text-sm font-semibold">Retry</button>
        </section>
      )}

      {view.kind === "ready" && view.rows.length === 0 && (
        <section className="flex flex-col gap-2 rounded-xl border border-[#E4E7EC] bg-white p-5">
          <h2 className="font-semibold">Your docket is empty</h2>
          <p className="text-sm text-[#344054]">Open a news story, click Sidebar in the toolbar, read the article, then click Save to docket on a bill.</p>
        </section>
      )}

      {view.kind === "ready" && view.rows.length > 0 && <Docket rows={view.rows} billHref={billHref} />}
    </div>
  );
}

function Docket({ rows, billHref }: { rows: Row[]; billHref: (id: string) => string }) {
  const changed = rows.flatMap(({ entry, record }) => {
    if (!record) return [];
    const c = changedSince(entry, record);
    return c.changed ? [{ record, ...c }] : [];
  });
  return (
    <>
      {changed.length > 0 && (
        <section aria-label="Changed since you last looked" className="flex flex-col gap-2.5 rounded-xl border border-[#C9D8FF] bg-white px-5 py-4">
          <h2 className="text-[13px] font-semibold text-[#163BA6]">Changed since you last looked</h2>
          <ul className="flex flex-wrap gap-3">
            {changed.map(({ record, from, to }) => (
              <li key={record.billId} className="min-w-64 flex-1">
                <a href={billHref(record.billId)} className="flex flex-col gap-1 rounded-lg border border-[#E4E7EC] px-3.5 py-3 text-[#101828] no-underline">
                  <span className="text-sm font-semibold">{record.displayNumber} · {record.shortTitle ?? record.title}</span>
                  <span className="text-[13px] text-[#475467]">Moved: {from ?? "Saved"} → {to}{record.latestAction ? `, ${longDate(record.latestAction.date)}` : ""}</span>
                </a>
              </li>
            ))}
          </ul>
        </section>
      )}
      <div className="overflow-x-auto rounded-xl border border-[#E4E7EC] bg-white">
        <table className="w-full min-w-[720px] text-left text-sm">
          <caption className="sr-only">Saved bills</caption>
          <thead className="border-b border-[#E4E7EC] text-xs uppercase tracking-wide text-[#475467]">
            <tr>
              <th scope="col" className="px-5 py-3">Bill</th>
              <th scope="col" className="px-5 py-3">Title</th>
              <th scope="col" className="px-5 py-3">Where</th>
              <th scope="col" className="px-5 py-3">Stage</th>
              <th scope="col" className="px-5 py-3 text-right">Last action</th>
            </tr>
          </thead>
          <tbody>
            {rows.map(({ entry, record }) => (
              <tr key={entry.billId} className="border-b border-[#F0F2F5] last:border-0">
                <td className="px-5 py-3.5 font-semibold">
                  <a href={billHref(entry.billId)} className="inline-flex min-h-11 items-center text-[#1F4FD8] underline">{record?.displayNumber ?? entry.billId}</a>
                </td>
                <td className="px-5 py-3.5">{record ? (record.shortTitle ?? record.title) : "Could not reach the official record"}</td>
                <td className="px-5 py-3.5 text-[#475467]">{record ? whereLabel(record) : ""}</td>
                <td className="px-5 py-3.5">{record ? stageLabel(record, stageFromRecord(record)) : ""}</td>
                <td className="px-5 py-3.5 text-right text-[#475467]">{record?.latestAction ? longDate(record.latestAction.date) : ""}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}
