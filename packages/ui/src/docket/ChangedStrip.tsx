import { Button, Link } from "@heroui/react";
import { changeLine, rowNumber, type DocketRow } from "./rows";

export interface ChangedItem {
  row: DocketRow;
  line: string;
}

/** Rows that moved since the reader last looked, newest first; each with the line the strip prints. */
export function changedItems(rows: readonly DocketRow[], now: Date): ChangedItem[] {
  return rows
    .flatMap((row) => {
      const line = row.record ? changeLine(row.entry, row.record, now) : null;
      return line ? [{ row, line }] : [];
    })
    .sort((a, b) => (b.row.record?.latestAction?.date ?? "").localeCompare(a.row.record?.latestAction?.date ?? ""));
}

const ITEM =
  "flex flex-col items-start justify-start gap-1 text-left rounded-[10px] border border-[#E4E7EC] px-3.5 py-3 text-[#101828] no-underline outline-none motion-safe:transition-colors hover:bg-[#F6F7F9] focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-[#1F4FD8]";

interface ChangedStripProps {
  items: readonly ChangedItem[];
  /** Saved bills whose official record could not be fetched, so they could not be checked for changes. */
  unchecked: number;
  billHref(billId: string): string;
  onRetry(): void;
}

export function ChangedStrip({ items, unchecked, billHref, onRetry }: ChangedStripProps) {
  return (
    <section aria-label="Changed since you last looked" className="flex flex-col gap-2.5 rounded-xl border border-[#C9D8FF] bg-white px-5 py-4">
      <h2 className="text-[13px] font-semibold text-[#163BA6]">Changed since you last looked</h2>
      {items.length > 0 && (
        <ul className="flex flex-wrap gap-3">
          {items.map(({ row, line }) => (
            <li key={row.entry.billId} className="flex min-w-0 flex-[1_1_260px]">
              <Link href={billHref(row.entry.billId)} className={`${ITEM} w-full`}>
                <span className="text-sm font-semibold leading-[1.25]">
                  {rowNumber(row)} · {row.record?.shortTitle ?? row.record?.title}
                </span>
                <span className="text-[13px] leading-[1.25] text-[#475467]">{line}</span>
              </Link>
            </li>
          ))}
        </ul>
      )}
      {items.length === 0 && unchecked === 0 && <p className="text-sm text-[#475467]">Nothing has changed since you last looked.</p>}
      {unchecked > 0 && (
        <div className="flex flex-wrap items-center gap-3">
          <p className="text-sm text-[#344054]">{`Could not check ${unchecked} bill${unchecked === 1 ? "" : "s"} for changes.`}</p>
          <Button variant="secondary" onPress={onRetry} className="h-11 min-h-11 rounded-lg border border-[#D0D5DD] bg-white px-3.5 text-sm font-semibold text-[#101828]">
            Retry
          </Button>
        </div>
      )}
    </section>
  );
}
