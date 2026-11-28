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

export function createLedger(store: LedgerStore) {
  return {
    async append(row: Omit<LedgerRow, "id" | "at">): Promise<LedgerRow> {
      const full: LedgerRow = { ...row, id: crypto.randomUUID(), at: Date.now() };
      const rows = await store.read();
      // ponytail: read-modify-write; two writers racing in the same tick can drop a row. A queue if that shows up.
      await store.write([full, ...rows].slice(0, MAX_ROWS));
      return full;
    },
    list: (): Promise<LedgerRow[]> => store.read(),
    async totals(): Promise<{ onDevice: number; cloud: number; lookups: number; articleTextSent: number }> {
      const rows = await store.read();
      const count = (where: Where) => rows.filter((r) => r.where === where).length;
      return {
        onDevice: count("on-device"),
        cloud: count("cloud"),
        lookups: count("lookup"),
        // Anything that came through the private door and did not stay on the device.
        articleTextSent: rows.filter((r) => r.door === "private" && r.where !== "on-device").length,
      };
    },
    clear: (): Promise<void> => store.write([]),
  };
}

export type Ledger = ReturnType<typeof createLedger>;

export function fromInferenceSource(src: string | undefined): Where {
  if (src === "on_device") return "on-device";
  if (src === "in_cloud") return "cloud";
  throw new Error(`Unknown inference source: ${String(src)}`);
}
