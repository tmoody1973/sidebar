import "@sidebar/ui/styles.css";
import { StrictMode, useCallback } from "react";
import { createRoot } from "react-dom/client";
import { summarizeOfficial } from "@sidebar/ai";
import type { BillRecord } from "@sidebar/core";
import { BillPage, markSeen } from "@sidebar/ui";
import { db, ensureSignedIn, lookupBill, startFirebase } from "../firebase";

const billId = new URLSearchParams(location.search).get("id") ?? "";

function Page() {
  const summarize = useCallback(async (input: { text: string; length: "page" }) => {
    await startFirebase();
    return summarizeOfficial(input);
  }, []);

  // Opening a saved bill clears it from the "changed" strip. Not saved: the update is refused, which is fine.
  const onLoaded = useCallback(async (record: BillRecord) => {
    try {
      await markSeen(db, await ensureSignedIn(), record);
    } catch {
      // Not in the docket.
    }
  }, []);

  return <BillPage billId={billId} lookupBill={lookupBill} summarize={summarize} onLoaded={onLoaded} docketHref="docket.html" />;
}

const root = document.getElementById("root");
if (!root) throw new Error("Bill root element missing");
createRoot(root).render(
  <StrictMode>
    <Page />
  </StrictMode>,
);
