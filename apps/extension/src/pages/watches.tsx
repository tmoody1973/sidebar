import "@sidebar/ui/styles.css";
import { StrictMode, useCallback } from "react";
import { createRoot } from "react-dom/client";
import { MEMBERS_US } from "@sidebar/core";
import { AppShell, deleteWatch, dismissMatch, listDocket, listWatches, saveBill, setPaused, WatchesPage } from "@sidebar/ui";
import { createWatch, db, ensureSignedIn, ledger, lookupBill } from "../firebase";
import { EXT_NAV } from "./nav";

function Page() {
  const loadWatches = useCallback(async () => listWatches(db, await ensureSignedIn(), ledger), []);
  const pause = useCallback(async (id: string, paused: boolean) => setPaused(db, await ensureSignedIn(), id, paused, ledger), []);
  const dismiss = useCallback(async (watchId: string, billId: string) => dismissMatch(db, await ensureSignedIn(), watchId, billId, ledger), []);
  const remove = useCallback(async (id: string) => deleteWatch(db, await ensureSignedIn(), id, ledger), []);
  const savedIds = useCallback(async () => new Set((await listDocket(db, await ensureSignedIn(), ledger)).map((e) => e.billId)), []);
  const addBill = useCallback(async (record: Parameters<typeof saveBill>[2]) => saveBill(db, await ensureSignedIn(), record, ledger), []);
  return (
    <AppShell current="watches" items={EXT_NAV}>
      <WatchesPage
        loadWatches={loadWatches}
        createWatch={createWatch}
        setPaused={pause}
        dismiss={dismiss}
        deleteWatch={remove}
        lookupBill={lookupBill}
        savedIds={savedIds}
        addBill={addBill}
        billHref={(id) => `bill.html?id=${encodeURIComponent(id)}`}
        members={MEMBERS_US}
      />
    </AppShell>
  );
}

const root = document.getElementById("root");
if (!root) throw new Error("Topic watches root element missing");
createRoot(root).render(
  <StrictMode>
    <Page />
  </StrictMode>,
);
