import { historyRows, longDate, type BillRecord } from "@sidebar/core";

export function HistoryTab({ record }: { record: BillRecord }) {
  return (
    <section className="flex flex-col gap-1 rounded-xl border border-[#E4E7EC] bg-white px-6 py-5">
      <h2 className="mb-2 text-[15px] font-semibold">Action history</h2>
      <ol aria-label="Action history">
        {historyRows(record).map((row, i) => (
          <li key={i} className="flex gap-4 border-t border-[#F0F2F5] py-3 text-sm">
            <time dateTime={row.date} className="w-[110px] flex-none text-[#475467]">{longDate(row.date)}</time>
            <span className="text-[#344054]">{row.text}</span>
          </li>
        ))}
      </ol>
    </section>
  );
}
