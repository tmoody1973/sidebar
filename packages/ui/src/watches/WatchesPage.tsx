import { useCallback, useEffect, useRef, useState } from "react";
import { AlertDialog, Button, Skeleton } from "@heroui/react";
import { watchName, type BillRecord, type Member } from "@sidebar/core";
import type { Watch, WatchMatch } from "./format";
import { NewWatchForm, type CreateWatchInput, type CreateWatchResult } from "./NewWatchForm";
import { WatchCard } from "./WatchCard";

type View = { kind: "loading" } | { kind: "error" } | { kind: "ready"; watches: Watch[] };

export interface WatchesPageProps {
  loadWatches(): Promise<Watch[]>;
  createWatch(input: CreateWatchInput): Promise<CreateWatchResult>;
  setPaused(id: string, paused: boolean): Promise<void>;
  dismiss(watchId: string, billId: string): Promise<void>;
  deleteWatch(id: string): Promise<void>;
  lookupBill(billId: string): Promise<BillRecord>;
  /** Bill IDs already in the docket. */
  savedIds(): Promise<Set<string>>;
  /** Saves a bill whose official record the card has just looked up (rule 4: never an unverified number). */
  addBill(record: BillRecord): Promise<void>;
  billHref(billId: string): string;
  members: readonly Member[];
  now?: () => Date;
}

const CARD = "flex flex-col gap-2 rounded-xl border border-[#E4E7EC] bg-white p-5";
const SECONDARY = "h-11 min-h-11 rounded-lg border border-[#D0D5DD] bg-white px-3.5 text-sm font-semibold text-[#101828]";
const byNewest = (a: Watch, b: Watch) => b.createdAt.getTime() - a.createdAt.getTime();

export function WatchesPage(props: WatchesPageProps) {
  const { loadWatches, createWatch, setPaused, dismiss, deleteWatch, lookupBill, savedIds, addBill, billHref, members, now: clock = () => new Date() } = props;
  const [view, setView] = useState<View>({ kind: "loading" });
  const [saved, setSaved] = useState<ReadonlySet<string>>(new Set());
  const [status, setStatus] = useState("");
  const [deleting, setDeleting] = useState<Watch | null>(null);

  // Only the newest load may update the page; a slower, superseded one (or one after unmount) is dropped.
  const latest = useRef(0);
  const load = useCallback(async (quiet = false) => {
    const mine = ++latest.current;
    if (!quiet) setView({ kind: "loading" });
    try {
      const watches = await loadWatches();
      if (mine === latest.current) setView({ kind: "ready", watches });
    } catch (error) {
      if (mine !== latest.current) return;
      console.error("Topic watches load failed", error);
      setView({ kind: "error" });
    }
  }, [loadWatches]);

  useEffect(() => {
    void load();
    return () => {
      latest.current += 1;
    };
  }, [load]);
  // A docket that cannot be read only means "Add to docket" is offered for a bill that may be saved; the rules refuse a second save.
  useEffect(() => {
    let live = true;
    savedIds().then((ids) => live && setSaved(ids)).catch(() => {});
    return () => {
      live = false;
    };
  }, [savedIds]);

  const change = (fn: (watches: Watch[]) => Watch[]) => setView((v) => (v.kind === "ready" ? { kind: "ready", watches: fn(v.watches) } : v));
  const replace = (next: Watch) => change((all) => all.map((w) => (w.id === next.id ? next : w)));
  const fail = (verb: string, error: unknown) => {
    console.error(`Could not ${verb}`, error);
    setStatus(`Could not ${verb}. Try again.`);
  };

  const created = (result: CreateWatchResult, keywords: string[]) => {
    const name = watchName(keywords);
    if (result.existing) return setStatus(`You already watch "${name}".`);
    const n = result.matches;
    setStatus(`Watching "${name}". ${n} matching bill${n === 1 ? "" : "s"} found now.`);
    void load(true);
  };

  const togglePause = (w: Watch) => {
    const next = { ...w, paused: !w.paused };
    replace(next);
    setPaused(w.id, next.paused).catch((error: unknown) => {
      replace(w);
      fail(next.paused ? "pause" : "resume", error);
    });
  };

  const dismissMatch = (w: Watch, m: WatchMatch) => {
    replace({ ...w, matches: w.matches.filter((x) => x.billId !== m.billId) });
    dismiss(w.id, m.billId).catch((error: unknown) => {
      change((all) => all.map((x) => (x.id === w.id && !x.matches.some((y) => y.billId === m.billId) ? { ...x, matches: [...x.matches, m].sort((a, b) => b.foundAt.getTime() - a.foundAt.getTime()) } : x)));
      fail("dismiss", error);
    });
  };

  const confirmDelete = () => {
    const target = deleting;
    setDeleting(null);
    if (!target) return;
    change((all) => all.filter((w) => w.id !== target.id));
    setStatus(`Deleted the watch "${watchName(target.keywords)}".`);
    deleteWatch(target.id).catch((error: unknown) => {
      change((all) => (all.some((w) => w.id === target.id) ? all : [...all, target].sort(byNewest)));
      fail("delete", error);
    });
  };

  const add = (record: BillRecord) => {
    setSaved((s) => new Set(s).add(record.billId));
    setStatus(`Saved ${record.displayNumber}. Only the bill number was sent.`);
    addBill(record).catch((error: unknown) => {
      setSaved((s) => new Set([...s].filter((id) => id !== record.billId)));
      fail(`save ${record.displayNumber}`, error);
    });
  };

  const now = clock();
  return (
    <div className="flex flex-col gap-5">
      <div>
        <h1 className="font-display text-3xl font-semibold">Topic watches</h1>
        <p className="mt-1 text-sm text-[#475467]">Follow an issue without knowing a bill number. Checked every night.</p>
      </div>

      <NewWatchForm members={members} createWatch={createWatch} onCreated={created} />

      <p role="status" className={status ? "text-sm text-[#344054]" : "sr-only"}>
        {status}
      </p>

      {view.kind === "loading" && (
        <div className="flex flex-col gap-3" aria-busy="true">
          <p className="text-sm text-[#344054]">Loading your topic watches…</p>
          <Skeleton className="h-[120px] w-full rounded-xl" />
          <Skeleton className="h-[120px] w-full rounded-xl" />
        </div>
      )}

      {view.kind === "error" && (
        <section className={CARD}>
          <h2 className="font-semibold">Could not load your topic watches</h2>
          <p className="text-sm text-[#344054]">Your watches are safe. Check your connection and try again.</p>
          <Button variant="secondary" onPress={() => void load()} className={`${SECONDARY} self-start`}>
            Retry
          </Button>
        </section>
      )}

      {view.kind === "ready" && view.watches.length === 0 && (
        <section className={CARD}>
          <h2 className="font-semibold">You have no topic watches yet</h2>
          <p className="text-sm text-[#344054]">
            Type a few words about an issue, such as school funding, and Sidebar lists the bills that match now, then checks every night for new ones.
          </p>
        </section>
      )}

      {view.kind === "ready" &&
        view.watches.map((w) => (
          <WatchCard
            key={w.id}
            watch={w}
            now={now}
            lookupBill={lookupBill}
            saved={saved}
            billHref={billHref}
            onPause={togglePause}
            onDelete={setDeleting}
            onDismiss={dismissMatch}
            onAdd={add}
          />
        ))}

      <AlertDialog.Backdrop isOpen={deleting !== null} onOpenChange={(open) => !open && setDeleting(null)}>
        <AlertDialog.Container>
          <AlertDialog.Dialog className="sm:max-w-[420px]">
            <AlertDialog.Header>
              <AlertDialog.Heading>{deleting ? `Delete the watch "${watchName(deleting.keywords)}"?` : ""}</AlertDialog.Heading>
            </AlertDialog.Header>
            <AlertDialog.Body>
              <p>Its keywords and listed bills are deleted from your account. Bills in your docket stay.</p>
            </AlertDialog.Body>
            <AlertDialog.Footer>
              <Button slot="close" variant="tertiary" className="h-11 min-h-11">
                Cancel
              </Button>
              <Button variant="danger" onPress={confirmDelete} className="h-11 min-h-11 !bg-[#B42318] text-white">
                Delete
              </Button>
            </AlertDialog.Footer>
          </AlertDialog.Dialog>
        </AlertDialog.Container>
      </AlertDialog.Backdrop>
    </div>
  );
}
