import "@sidebar/ui/styles.css";
import { StrictMode, useCallback } from "react";
import { createRoot } from "react-dom/client";
import { getModelStatus } from "@sidebar/ai";
import { AppShell, DeviceNote, DocketPage, listDocket, removeBill, saveBill } from "@sidebar/ui";
import { db, ensureSignedIn, ledger, lookupBill } from "../firebase";
import { EXT_NAV } from "./nav";

function Page() {
  const loadEntries = useCallback(async () => listDocket(db, await ensureSignedIn(), ledger), []);
  const addBill = useCallback(async (record: Parameters<typeof saveBill>[2]) => saveBill(db, await ensureSignedIn(), record, ledger), []);
  const remove = useCallback(async (billId: string) => removeBill(db, await ensureSignedIn(), billId, ledger), []);
  return (
    <AppShell current="docket" items={EXT_NAV} message={new URLSearchParams(location.search).has("deleted") ? "Everything was deleted." : null} note={<DeviceNote ledger={ledger} modelStatus={getModelStatus} scope="extension" />}>
      <DocketPage
        loadEntries={loadEntries}
        lookupBill={lookupBill}
        addBill={addBill}
        removeBill={remove}
        billHref={(id) => `bill.html?id=${encodeURIComponent(id)}`}
      />
    </AppShell>
  );
}

const root = document.getElementById("root");
if (!root) throw new Error("Docket root element missing");
createRoot(root).render(
  <StrictMode>
    <Page />
  </StrictMode>,
);
