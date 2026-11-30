import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AlertDialog, Button, Skeleton } from "@heroui/react";
import { lastSeenOf, type BillRecord } from "@sidebar/core";
import { downloadText } from "../download";
import type { DocketEntry } from "./data";
import { AddBillDialog } from "./AddBillDialog";
import { ChangedStrip, changedItems } from "./ChangedStrip";
import { DocketControls } from "./DocketControls";
import { DocketTable } from "./DocketTable";
import { docketCsv, filterRows, focusAfterRemove, groupRows, NO_FILTER, rowNumber, type DocketFilter, type DocketRow, type FocusTarget } from "./rows";

type FocusRequest = FocusTarget | { kind: "remove"; billId: string };
type View = { kind: "loading" } | { kind: "error" } | { kind: "ready"; rows: DocketRow[] };

export interface DocketPageProps {
  loadEntries(): Promise<DocketEntry[]>;
  lookupBill(billId: string): Promise<BillRecord>;
  /** Saves a bill whose official record the page has just looked up (rule 4: never an unverified number). */
  addBill(record: BillRecord): Promise<void>;
  removeBill(billId: string): Promise<void>;
  billHref(billId: string): string;
  /** Website only: the empty state links to the install page. */
  extensionHref?: string;
  now?: () => Date;
}

const BUTTON = "h-11 min-h-11 rounded-lg px-3.5 text-sm font-semibold";
const SECONDARY = `${BUTTON} border border-[#D0D5DD] bg-white text-[#101828]`;
const CARD = "flex flex-col gap-2 rounded-xl border border-[#E4E7EC] bg-white p-5";
const csvName = (now: Date) => `sidebar-docket-${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}.csv`;

export function DocketPage({ loadEntries, lookupBill, addBill, removeBill, billHref, extensionHref, now: clock = () => new Date() }: DocketPageProps) {
  const [view, setView] = useState<View>({ kind: "loading" });
  const [filter, setFilter] = useState<DocketFilter>(NO_FILTER);
  const [status, setStatus] = useState("");
  const [adding, setAdding] = useState(false);
  const [removing, setRemoving] = useState<DocketRow | null>(null);
  const [focusReq, setFocusReq] = useState<FocusRequest | null>(null);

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

  // The dialog hands focus back to the Remove button it was opened from, which may be gone by then; move focus once it has done so.
  useEffect(() => {
    if (!focusReq) return;
    const css = (v: string) => v.replace(/["\\]/g, "\\$&");
    const find = (): HTMLElement | null =>
      focusReq.kind === "row" ? document.querySelector(`[data-bill-link="${css(focusReq.billId)}"]`)
      : focusReq.kind === "remove" ? document.querySelector(`[data-remove-for="${css(focusReq.billId)}"]`)
      : focusReq.kind === "topic" ? document.querySelector(`[data-topic-heading="${css(focusReq.topic)}"]`)
      : document.getElementById("docket-heading");
    const frame = requestAnimationFrame(() => requestAnimationFrame(() => {
      (find() ?? document.getElementById("docket-heading"))?.focus();
      setFocusReq(null);
    }));
    return () => cancelAnimationFrame(frame);
  }, [focusReq]);

  const rows = view.kind === "ready" ? view.rows : [];
  const mutateRows = (change: (current: DocketRow[]) => DocketRow[]) => setView((v) => (v.kind === "ready" ? { kind: "ready", rows: change(v.rows) } : v));
  const now = clock();
  const savedIds = useMemo(() => new Set(rows.map((r) => r.entry.billId)), [rows]);

  const onSaved = (record: BillRecord, message: string) => {
    const entry: DocketEntry = { billId: record.billId, ...lastSeenOf(record) };
    mutateRows((current) => [...current, { entry, record }]);
    setStatus(message);
  };

  // Cancel or Escape: focus goes back to the Remove button the dialog was opened from.
  const cancelRemove = () => {
    if (removing) setFocusReq({ kind: "remove", billId: removing.entry.billId });
    setRemoving(null);
  };

  // The row leaves at once; the delete is not awaited (it does not settle offline). A rejection puts the row back.
  const confirmRemove = () => {
    const target = removing;
    setRemoving(null);
    if (!target) return;
    const number = rowNumber(target);
    setFocusReq(focusAfterRemove(groups, target.entry.billId));
    mutateRows((current) => current.filter((r) => r.entry.billId !== target.entry.billId));
    setStatus(`Removed ${number} from your docket.`);
    removeBill(target.entry.billId).catch((error: unknown) => {
      console.error("Remove failed", error);
      mutateRows((current) => (current.some((r) => r.entry.billId === target.entry.billId) ? current : [...current, target]));
      setStatus(`Could not remove ${number}. Try again.`);
      setFocusReq({ kind: "remove", billId: target.entry.billId });
    });
  };

  const ready = view.kind === "ready";
  const filtered = filterRows(rows, filter);
  const groups = groupRows(filtered);
  const strip = changedItems(rows, now);
  const unchecked = rows.filter((r) => r.record === null).length;

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 id="docket-heading" tabIndex={-1} className="font-display text-3xl font-semibold outline-none">Your docket</h1>
          <p className="mt-1 min-h-5 text-sm text-[#475467]" aria-hidden={!ready}>
            {ready ? `${rows.length} bill${rows.length === 1 ? "" : "s"} saved.` : "\u00A0"}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="secondary" isDisabled={!ready || rows.length === 0} onPress={() => downloadText(csvName(now), docketCsv(rows), "text/csv;charset=utf-8")} className={SECONDARY}>
            Download CSV
          </Button>
          <Button variant="primary" isDisabled={!ready} onPress={() => setAdding(true)} className={BUTTON}>
            Add bill by number
          </Button>
        </div>
      </div>

      <p role="status" className={status ? "text-sm text-[#344054]" : "sr-only"}>
        {status}
      </p>

      {view.kind === "loading" && (
        <div className="flex flex-col gap-3" aria-busy="true">
          <p className="text-sm text-[#344054]">Checking each saved bill against the official record…</p>
          <Skeleton className="h-[88px] w-full rounded-xl" />
          <Skeleton className="h-11 w-full rounded-lg" />
          {[0, 1, 2, 3, 4].map((i) => (
            <Skeleton key={i} className="h-12 w-full rounded-lg" />
          ))}
        </div>
      )}

      {view.kind === "error" && (
        <section className={CARD}>
          <h2 className="font-semibold">Could not load your docket</h2>
          <p className="text-sm text-[#344054]">Your saved bills are safe. Check your connection and try again.</p>
          <Button variant="secondary" onPress={() => void load()} className={`${SECONDARY} self-start`}>
            Retry
          </Button>
        </section>
      )}

      {ready && rows.length === 0 && (
        <section className={CARD}>
          <h2 className="font-semibold">Your docket is empty</h2>
          <p className="text-sm text-[#344054]">Open a news story, click Sidebar in the toolbar, read the article, then click Save to docket on a bill.</p>
          {extensionHref && (
            <a href={extensionHref} className="inline-flex min-h-11 items-center self-start text-sm font-semibold text-[#1F4FD8] underline">
              Get the extension
            </a>
          )}
        </section>
      )}

      {ready && rows.length > 0 && (
        <>
          <ChangedStrip items={strip} unchecked={unchecked} billHref={billHref} onRetry={() => void load()} />
          <DocketControls filter={filter} onChange={setFilter} />
          {groups.length === 0 && (
            <section className={CARD}>
              <p className="text-sm text-[#344054]">No saved bill matches this search.</p>
              <Button variant="secondary" onPress={() => setFilter(NO_FILTER)} className={`${SECONDARY} self-start`}>
                Clear search and filters
              </Button>
            </section>
          )}
          {groups.map((g) => (
            <DocketTable key={g.topic} topic={g.topic} rows={g.rows} now={now} billHref={billHref} onRemove={setRemoving} />
          ))}
        </>
      )}

      <AddBillDialog isOpen={adding} onOpenChange={setAdding} now={now} savedIds={savedIds} lookupBill={lookupBill} addBill={addBill} onSaved={onSaved} />

      <AlertDialog.Backdrop isKeyboardDismissDisabled={false} isOpen={removing !== null} onOpenChange={(open) => !open && cancelRemove()}>
        <AlertDialog.Container>
          <AlertDialog.Dialog className="sm:max-w-[420px]">
            <AlertDialog.Header>
              <AlertDialog.Heading>{removing ? `Remove ${rowNumber(removing)} from your docket?` : ""}</AlertDialog.Heading>
            </AlertDialog.Header>
            <AlertDialog.Body>
              <p>Its bill number is deleted from your account. You can add it again by number.</p>
            </AlertDialog.Body>
            <AlertDialog.Footer>
              <Button slot="close" variant="tertiary" className="h-11 min-h-11">
                Cancel
              </Button>
              <Button variant="danger" onPress={confirmRemove} className="h-11 min-h-11 !bg-[#B42318] text-white">
                Remove
              </Button>
            </AlertDialog.Footer>
          </AlertDialog.Dialog>
        </AlertDialog.Container>
      </AlertDialog.Backdrop>
    </div>
  );
}
