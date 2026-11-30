import { useEffect, useState } from "react";
import { Button, Chip, Link, Skeleton } from "@heroui/react";
import { displayNumber, parseBillId, watchName, type BillRecord } from "@sidebar/core";
import { UNREACHABLE_TITLE } from "../docket/rows";
import { matchNote, matchTag, metaLine, type Watch, type WatchMatch } from "./format";

export interface WatchCardProps {
  watch: Watch;
  now: Date;
  lookupBill(billId: string): Promise<BillRecord>;
  saved: ReadonlySet<string>;
  billHref(billId: string): string;
  onPause(watch: Watch): void;
  onDelete(watch: Watch): void;
  onDismiss(watch: Watch, match: WatchMatch, number: string): void;
  onAdd(record: BillRecord): void;
}

const BUTTON = "h-11 min-h-11 rounded-lg px-3.5 text-[13px]";
const SECONDARY = `${BUTTON} border border-[#D0D5DD] bg-white font-semibold text-[#101828]`;
// New is blue; Moved is the grey of a public lookup: amber means "sent to the cloud" and is never used here (decision W6).
const TAGS = {
  new: { word: "New", className: "!bg-[#E3ECFF] !text-[#163BA6]" },
  moved: { word: "Moved", className: "!bg-[#F0F2F5] !text-[#344054]" },
} as const;

const numberOf = (billId: string, record: BillRecord | null | undefined) => {
  if (record) return record.displayNumber;
  const parts = parseBillId(billId);
  return parts ? displayNumber(parts) : billId;
};

type Looked = Record<string, BillRecord | null>;

export function WatchCard({ watch, now, lookupBill, saved, billHref, onPause, onDelete, onDismiss, onAdd }: WatchCardProps) {
  const [records, setRecords] = useState<Looked>({});
  const name = watchName(watch.keywords);

  // One official lookup per shown bill, once; a failed one is recorded as null so the row can say so.
  useEffect(() => {
    let live = true;
    const missing = watch.matches.filter((m) => !(m.billId in records));
    if (missing.length === 0) return;
    void Promise.allSettled(missing.map((m) => lookupBill(m.billId))).then((settled) => {
      if (!live) return;
      const found = missing.map((m, i): [string, BillRecord | null] => {
        const s = settled[i];
        return [m.billId, s?.status === "fulfilled" ? s.value : null];
      });
      setRecords((current) => ({ ...current, ...Object.fromEntries(found) }));
    });
    return () => {
      live = false;
    };
  }, [watch.matches, lookupBill]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <section className="flex flex-col gap-3 rounded-xl border border-[#E4E7EC] bg-white px-6 py-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-[17px] font-semibold">{name}</h2>
          <div className="mt-0.5 text-[13px] text-[#475467]">{metaLine(watch, now)}</div>
        </div>
        <div className="flex gap-2">
          <Button variant="secondary" onPress={() => onPause(watch)} className={SECONDARY}>
            {watch.paused ? "Resume" : "Pause"}
          </Button>
          <Button variant="secondary" onPress={() => onDelete(watch)} className={SECONDARY}>
            Delete
          </Button>
        </div>
      </div>
      {watch.matches.length === 0 && (
        <p className="border-t border-[#F0F2F5] pt-3 text-sm text-[#344054]">No bill matches these words yet. Sidebar checks again tonight.</p>
      )}
      {watch.matches.map((m) => {
        const looked = m.billId in records;
        const record = records[m.billId] ?? null;
        if (!looked) return <Skeleton key={m.billId} className="h-11 w-full rounded-lg" />;
        const number = numberOf(m.billId, record);
        const tag = TAGS[matchTag(m.foundAt, record)];
        const inDocket = saved.has(m.billId);
        return (
          <div key={m.billId} data-match className="flex flex-wrap items-center gap-3 border-t border-[#F0F2F5] pt-3">
            <Chip className={`flex-none rounded-[10px] px-[9px] py-1 text-xs font-semibold ${tag.className}`}>{tag.word}</Chip>
            <div className="min-w-0 flex-[1_1_280px]">
              <Link href={billHref(m.billId)} className="inline-block py-3 text-sm font-semibold text-[#101828] no-underline">
                {`${number} · ${record?.title ?? m.title}`}
              </Link>
              <div className="-mt-2.5 mb-1 text-[13px] text-[#475467]">{record ? matchNote(record, now) : UNREACHABLE_TITLE}</div>
            </div>
            <Button
              variant="secondary"
              isDisabled={inDocket || !record}
              onPress={() => record && onAdd(record)}
              className={`${BUTTON} border bg-white font-semibold ${inDocket || !record ? "border-[#E4E7EC] !bg-[#F0F2F5] text-[#475467] !opacity-100" : "border-[#1F4FD8] text-[#1F4FD8]"}`}
            >
              {inDocket ? "In your docket" : "Add to docket"}
            </Button>
            <Button
              variant="secondary"
              aria-label={`Dismiss ${number} from "${name}"`}
              onPress={() => onDismiss(watch, m, number)}
              className={`${BUTTON} border border-[#D0D5DD] bg-white font-medium text-[#344054]`}
            >
              Dismiss
            </Button>
          </div>
        );
      })}
    </section>
  );
}
