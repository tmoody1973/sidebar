import { useCallback, useEffect, useRef, useState } from "react";
import { AlertDialog, Button, Card, Skeleton } from "@heroui/react";
import type { Ledger, LedgerRow, LedgerTotals } from "@sidebar/core";
import { downloadText } from "../download";
import { ledgerCsv } from "./format";
import { LedgerTable } from "./LedgerTable";
import { ReadingTrail } from "./ReadingTrail";

type View = { kind: "loading" } | { kind: "error" } | { kind: "ready"; rows: LedgerRow[]; totals: LedgerTotals };

const CLEAR_FAILED = "Could not clear the privacy ledger. Nothing was deleted. Try again.";
const SECONDARY = "min-h-11 rounded-lg border border-[#D0D5DD] bg-white px-3.5 text-sm font-semibold text-[#101828]";
const isoDay = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

function Tile({ label, value, tone, labelTone }: { label: string; value: number; tone: string; labelTone: string }) {
  return (
    <Card className={`gap-0 rounded-xl px-5 py-4 shadow-none ${tone}`}>
      <div className={`text-[13px] leading-[normal] ${labelTone}`}>{label}</div>
      <div data-testid="total" className="font-display text-[32px] font-semibold leading-[normal] tabular-nums">{value}</div>
    </Card>
  );
}

function Tiles({ totals }: { totals: LedgerTotals }) {
  return (
    <div className="grid gap-3 [grid-template-columns:repeat(auto-fit,minmax(180px,1fr))]">
      <Tile label="Ran on this device" value={totals.onDevice} tone="bg-[#E3F4EE] text-[#0B6B50]" labelTone="text-[#0B6B50]" />
      <Tile label="Sent to the cloud" value={totals.cloud} tone="bg-[#FDF0E1] text-[#7A3A05]" labelTone="text-[#7A3A05]" />
      <Tile label="Public record lookups" value={totals.lookups} tone="border border-[#E4E7EC] bg-white text-[#101828]" labelTone="text-[#475467]" />
      <Tile label="Article text sent" value={totals.articleTextSent} tone="bg-[#101828] text-white" labelTone="text-[#D0D5DD]" />
    </div>
  );
}

function Notice({ title, body, children }: { title: string; body: string; children?: React.ReactNode }) {
  return (
    <section className="flex flex-col gap-2 rounded-xl border border-[#E4E7EC] bg-white p-5">
      <h2 className="font-semibold">{title}</h2>
      <p className="text-sm text-[#344054]">{body}</p>
      {children}
    </section>
  );
}

export function LedgerPage({ ledger, note, now = () => new Date() }: { ledger: Ledger; note?: string; now?: () => Date }) {
  const [view, setView] = useState<View>({ kind: "loading" });
  const [actionError, setActionError] = useState<string | null>(null);
  // Only the newest load may update the page.
  const latest = useRef(0);

  const load = useCallback(async () => {
    const mine = ++latest.current;
    setView({ kind: "loading" });
    try {
      const [rows, totals] = await Promise.all([ledger.list(), ledger.totals()]);
      if (mine === latest.current) setView({ kind: "ready", rows, totals });
    } catch (error) {
      if (mine !== latest.current) return;
      console.error("Privacy ledger read failed", error);
      setView({ kind: "error" });
    }
  }, [ledger]);

  useEffect(() => {
    void load();
    return () => {
      latest.current += 1;
    };
  }, [load]);

  const rows = view.kind === "ready" ? view.rows : [];
  const canAct = view.kind === "ready" && rows.length > 0;

  const exportLog = () => downloadText(`sidebar-privacy-ledger-${isoDay(now())}.csv`, ledgerCsv(rows), "text/csv;charset=utf-8");

  const clear = async (close: () => void) => {
    try {
      await ledger.clear();
      setActionError(null);
      close();
      await load();
    } catch (error) {
      console.error("Privacy ledger clear failed", error);
      setActionError(CLEAR_FAILED);
      close();
    }
  };

  return (
    <div className="flex flex-col gap-5" aria-busy={view.kind === "loading"}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-[30px] font-semibold leading-tight">Privacy ledger</h1>
          <p className="mt-1 text-sm text-[#475467]">Every AI call and every request, and exactly what was sent.</p>
          <p className="mt-1 text-[13px] text-[#475467]">Firebase's own background traffic, such as keeping you signed in, is not listed.</p>
          {note && <p className="mt-1 text-[13px] text-[#475467]">{note}</p>}
        </div>
        <div className="flex gap-2">
          <Button variant="secondary" className={SECONDARY} isDisabled={!canAct} onPress={exportLog}>Export log</Button>
        <AlertDialog.Root>
          <Button variant="secondary" className={SECONDARY} isDisabled={!canAct}>Clear log</Button>
          <AlertDialog.Backdrop>
            <AlertDialog.Container>
              <AlertDialog.Dialog>
                {({ close }) => (
                  <>
                    <AlertDialog.Header>
                      <AlertDialog.Heading>Clear the privacy ledger?</AlertDialog.Heading>
                    </AlertDialog.Header>
                    <AlertDialog.Body>
                      <p>This deletes every row stored here. It cannot be undone. Use Export log first if you want a copy.</p>
                    </AlertDialog.Body>
                    <AlertDialog.Footer>
                      <Button variant="secondary" className="min-h-11" onPress={close}>Cancel</Button>
                      <Button variant="danger" className="min-h-11 bg-[#B42318] text-white" onPress={() => void clear(close)}>Clear log</Button>
                    </AlertDialog.Footer>
                  </>
                )}
              </AlertDialog.Dialog>
            </AlertDialog.Container>
          </AlertDialog.Backdrop>
        </AlertDialog.Root>
        </div>
      </div>

      {actionError && <p role="alert" className="text-sm text-[#B42318]">{actionError}</p>}

      {view.kind === "loading" && (
        <div className="flex flex-col gap-5">
          <p className="text-sm text-[#344054]">Reading the privacy ledger on this device…</p>
          <div className="grid gap-3 [grid-template-columns:repeat(auto-fit,minmax(180px,1fr))]">
            {[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-[88px] rounded-xl" />)}
          </div>
          <div className="flex flex-col gap-2">
            {[0, 1, 2, 3, 4, 5].map((i) => <Skeleton key={i} className="h-11 w-full rounded-lg" />)}
          </div>
        </div>
      )}

      {view.kind === "error" && (
        <Notice title="Could not read the privacy ledger" body="Nothing was deleted. The log is still stored on this device.">
          <Button variant="secondary" className={`${SECONDARY} self-start`} onPress={() => void load()}>Retry</Button>
        </Notice>
      )}

      {view.kind === "ready" && (
        <>
          <Tiles totals={view.totals} />
          {view.rows.length === 0 ? (
            <Notice title="Nothing has been logged yet" body="Each time Sidebar runs a model or sends a request, a row appears here with exactly what was sent." />
          ) : (
            <LedgerTable rows={view.rows} now={now()} />
          )}
          <ReadingTrail />
        </>
      )}
    </div>
  );
}
