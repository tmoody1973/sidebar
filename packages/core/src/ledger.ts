// Privacy ledger: one row per model call and per outbound action Sidebar's code starts.
// Stored only on this device. Totals are computed from the rows, never typed in.

export type Where = "on-device" | "cloud" | "lookup" | "account";
export type Door = "private" | "public" | "none";

export interface LedgerRow {
  id: string;
  at: number;
  task: string;
  where: Where;
  door: Door;
  sent: string;
  // Rows written for one reader-approved cloud step share an id, so the step counts once.
  group?: string;
}

export interface LedgerStore {
  read(): Promise<LedgerRow[]>;
  write(rows: LedgerRow[]): Promise<void>;
}

const MAX_ROWS = 5000;

export function memoryStore(): LedgerStore {
  let rows: LedgerRow[] = [];
  return {
    read: async () => rows,
    write: async (next) => {
      rows = next;
    },
  };
}

export function localStorageStore(key = "ledger"): LedgerStore {
  return {
    read: async () => {
      const raw = globalThis.localStorage.getItem(key);
      return raw ? (JSON.parse(raw) as LedgerRow[]) : [];
    },
    write: async (rows) => globalThis.localStorage.setItem(key, JSON.stringify(rows)),
  };
}

export function chromeStorageStore(key = "ledger"): LedgerStore {
  return {
    read: async () => {
      const stored = await chrome.storage.local.get(key);
      return (stored[key] as LedgerRow[] | undefined) ?? [];
    },
    write: async (rows) => chrome.storage.local.set({ [key]: rows }),
  };
}

export type LedgerTotals = { onDevice: number; cloud: number; lookups: number; articleTextSent: number };

export function totalsOf(rows: readonly LedgerRow[]): LedgerTotals {
  const count = (where: Where) => rows.filter((r) => r.where === where).length;
  const sentPrivate = rows.filter((r) => r.door === "private" && r.where !== "on-device");
  return {
    onDevice: count("on-device"),
    cloud: count("cloud"),
    lookups: count("lookup"),
    // Anything that came through the private door and did not stay on the device: one per approval group, one per ungrouped row.
    articleTextSent: sentPrivate.filter((r) => !r.group).length + new Set(sentPrivate.flatMap((r) => (r.group ? [r.group] : []))).size,
  };
}

/** Monday 00:00 local time of the week holding `now`, in epoch ms. */
export function startOfWeek(now: Date): number {
  const daysSinceMonday = (now.getDay() + 6) % 7;
  return new Date(now.getFullYear(), now.getMonth(), now.getDate() - daysSinceMonday).getTime();
}

export function createLedger(store: LedgerStore) {
  // Appends run one after another so parallel lookups never overwrite each other's rows (rule 5).
  // ponytail: serialises within one page; two extension pages appending in the same instant can still race.
  let queue: Promise<unknown> = Promise.resolve();
  // Ids of the rows this instance wrote, so a page can tell its own rows from other Sidebar pages' (the store is shared).
  const written = new Set<string>();
  return {
    append(row: Omit<LedgerRow, "id" | "at">): Promise<LedgerRow> {
      const full: LedgerRow = { ...row, id: crypto.randomUUID(), at: Date.now() };
      written.add(full.id);
      const next = queue.then(async () => {
        const rows = await store.read();
        await store.write([full, ...rows].slice(0, MAX_ROWS));
        return full;
      });
      queue = next.catch(() => undefined);
      return next;
    },
    // Replaces the wording of one row in place (same id, time and position), in the same queue as append. Only `sent` can
    // change: it is not what totals count. An unknown id changes nothing. Used to correct a row to the true source once known.
    amend(id: string, patch: Partial<Pick<LedgerRow, "sent">>): Promise<void> {
      const next = queue.then(async () => {
        const rows = await store.read();
        if (!rows.some((r) => r.id === id)) return;
        await store.write(rows.map((r) => (r.id === id ? { ...r, ...(patch.sent === undefined ? {} : { sent: patch.sent }) } : r)));
      });
      queue = next.catch(() => undefined);
      return next;
    },
    // Drops rows older than `before` (epoch ms), in the same queue as append. Returns how many were dropped.
    prune(before: number): Promise<number> {
      const next = queue.then(async () => {
        const rows = await store.read();
        const kept = rows.filter((r) => r.at >= before);
        if (kept.length !== rows.length) await store.write(kept);
        return rows.length - kept.length;
      });
      queue = next.catch(() => undefined);
      return next;
    },
    list: (): Promise<LedgerRow[]> => store.read(),
    // Stored rows this instance appended (same order as list()); rows dropped by MAX_ROWS are absent.
    async mine(): Promise<LedgerRow[]> {
      return (await store.read()).filter((r) => written.has(r.id));
    },
    async totals(): Promise<LedgerTotals> {
      return totalsOf(await store.read());
    },
    clear: (): Promise<void> => store.write([]),
  };
}

/** Start of the local day `days` back, in epoch ms: rows before it are older than the reader's retention. "forever" never prunes. */
export function retentionCutoff(days: 7 | 30 | "forever", now: Date): number | null {
  return days === "forever" ? null : new Date(now.getFullYear(), now.getMonth(), now.getDate() - days).getTime();
}

export type Ledger = ReturnType<typeof createLedger>;

export function fromInferenceSource(src: string | undefined): Where {
  if (src === "on_device") return "on-device";
  if (src === "in_cloud") return "cloud";
  throw new Error(`Unknown inference source: ${String(src)}`);
}
