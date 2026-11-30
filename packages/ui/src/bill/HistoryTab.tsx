import { HISTORY_CAP, historyMayBeCut, historyRows, longDate, type BillRecord } from "@sidebar/core";
import { PlannedCard } from "./PlannedCard";

const NO_ACTIONS = "The official record lists no actions for this bill yet.";
const RELATED_PLANNED = "Related bills on this page are not built yet. The Sidebar panel finds related bills for the story you are reading.";

export function HistoryTab({ record }: { record: BillRecord }) {
  const rows = historyRows(record);
  return (
    <div className="flex flex-col gap-5">
      <section className="flex flex-col gap-1 rounded-xl border border-[#E4E7EC] bg-white px-6 py-5">
        <h2 className="mb-2 text-[15px] font-semibold">Action history</h2>
        {historyMayBeCut(record) && (
          <p className="mb-2 text-[13px] text-[#475467]">
            Showing the {HISTORY_CAP} most recent actions. The <a href={record.officialUrl} target="_blank" rel="noreferrer" className="text-[#1F4FD8] underline">official record</a> has the full list.
          </p>
        )}
        {rows.length === 0 ? (
          <p className="border-t border-[#F0F2F5] py-3 text-sm text-[#344054]">{NO_ACTIONS}</p>
        ) : (
          <ol aria-label="Action history">
            {rows.map((row, i) => (
              <li key={i} className="flex gap-4 border-t border-[#F0F2F5] py-3 text-sm">
                <time dateTime={row.date} className="w-[110px] flex-none text-[#475467]">{longDate(row.date)}</time>
                <span className="min-w-0 text-[#344054]">{row.text}</span>
              </li>
            ))}
          </ol>
        )}
      </section>
      <PlannedCard title="Related bills">{RELATED_PLANNED}</PlannedCard>
    </div>
  );
}
