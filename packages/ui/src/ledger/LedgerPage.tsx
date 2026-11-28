import { useCallback, useEffect, useState } from "react";
import type { Ledger, LedgerRow, Where } from "@sidebar/core";
import { Badge } from "../Badge";

type Totals = Awaited<ReturnType<Ledger["totals"]>>;

const time = (at: number) => new Date(at).toLocaleString("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });

function WhereBadge({ where }: { where: Where }) {
  if (where === "account") return <span className="inline-flex rounded-full bg-[#F0F2F5] px-2.5 py-1 text-xs font-medium text-[#344054]">Account</span>;
  return <Badge kind={where} />;
}

function Total({ label, value, tone }: { label: string; value: number; tone: string }) {
  return (
    <div className={`rounded-xl px-5 py-4 ${tone}`}>
      <div className="text-[13px]">{label}</div>
      <div data-testid="total" className="text-3xl font-semibold">{value}</div>
    </div>
  );
}

export function LedgerPage({ ledger, note }: { ledger: Ledger; note?: string }) {
  const [rows, setRows] = useState<LedgerRow[] | null>(null);
  const [totals, setTotals] = useState<Totals | null>(null);
  const [confirming, setConfirming] = useState(false);

  const load = useCallback(async () => {
    setRows(await ledger.list());
    setTotals(await ledger.totals());
  }, [ledger]);

  useEffect(() => void load(), [load]);

  const clear = async () => {
    await ledger.clear();
    setConfirming(false);
    await load();
  };

  return (
    <main className="mx-auto flex max-w-5xl flex-col gap-5 px-6 py-8 text-[#101828]">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-3xl font-semibold">Privacy ledger</h1>
          <p className="mt-1 text-sm text-[#475467]">
            This lists every request Sidebar's code makes. Firebase's own background traffic, such as keeping you signed in, is not listed. Stored only on this device.
          </p>
          {note && <p className="mt-1 text-sm text-[#475467]">{note}</p>}
        </div>
        {!confirming ? (
          <button type="button" onClick={() => setConfirming(true)} className="min-h-11 rounded-lg border border-[#D0D5DD] bg-white px-4 text-sm font-semibold">
            Clear ledger
          </button>
        ) : (
          <div role="group" aria-label="Confirm clearing the ledger" className="flex items-center gap-2">
            <span className="text-sm">Clear every row? This cannot be undone.</span>
            <button type="button" onClick={() => void clear()} className="min-h-11 rounded-lg border border-[#B42318] px-4 text-sm font-semibold text-[#B42318]">Yes, clear it</button>
            <button type="button" onClick={() => setConfirming(false)} className="min-h-11 rounded-lg border border-[#D0D5DD] px-4 text-sm font-semibold">Cancel</button>
          </div>
        )}
      </div>

      {totals && (
        <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
          <Total label="Ran on this device" value={totals.onDevice} tone="bg-[#E3F4EE] text-[#0B6B50]" />
          <Total label="Sent to the cloud" value={totals.cloud} tone="bg-[#FDF0E1] text-[#7A3A05]" />
          <Total label="Public lookups" value={totals.lookups} tone="border border-[#E4E7EC] bg-white" />
          <Total label="Article text sent" value={totals.articleTextSent} tone="bg-[#101828] text-white" />
        </div>
      )}

      {rows === null && <p className="text-sm text-[#344054]">Loading the ledger…</p>}
      {rows?.length === 0 && <p className="rounded-xl border border-[#E4E7EC] bg-white p-5 text-sm">The ledger is empty.</p>}
      {rows && rows.length > 0 && (
        <div className="overflow-x-auto rounded-xl border border-[#E4E7EC] bg-white">
          <table className="w-full min-w-[720px] text-left text-sm">
            <caption className="sr-only">Every request Sidebar's code made</caption>
            <thead className="border-b border-[#E4E7EC] text-xs uppercase tracking-wide text-[#475467]">
              <tr>
                <th scope="col" className="px-5 py-3">Time</th>
                <th scope="col" className="px-5 py-3">Task</th>
                <th scope="col" className="px-5 py-3">Ran where</th>
                <th scope="col" className="px-5 py-3">What left this device</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.id} className="border-b border-[#F0F2F5] last:border-0">
                  <td className="whitespace-nowrap px-5 py-3 text-[#475467]">{time(r.at)}</td>
                  <td className="px-5 py-3 font-medium">{r.task}</td>
                  <td className="px-5 py-3"><WhereBadge where={r.where} /></td>
                  <td className="px-5 py-3 text-[#344054]">{r.sent}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </main>
  );
}
