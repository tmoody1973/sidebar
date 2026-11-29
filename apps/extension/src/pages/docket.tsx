import "@sidebar/ui/styles.css";
import { StrictMode, useCallback } from "react";
import { createRoot } from "react-dom/client";
import { DocketPage, listDocket } from "@sidebar/ui";
import { db, ensureSignedIn, ledger, lookupBill } from "../firebase";

function Page() {
  const loadEntries = useCallback(async () => listDocket(db, await ensureSignedIn(), ledger), []);
  return <DocketPage loadEntries={loadEntries} lookupBill={lookupBill} billHref={(id) => `bill.html?id=${encodeURIComponent(id)}`} />;
}

const root = document.getElementById("root");
if (!root) throw new Error("Docket root element missing");
createRoot(root).render(
  <StrictMode>
    <Page />
  </StrictMode>,
);
