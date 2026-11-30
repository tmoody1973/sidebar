import "@sidebar/ui/styles.css";
import { StrictMode, useCallback } from "react";
import { createRoot } from "react-dom/client";
import { cloudReason, getModelStatus, summarizeOfficial, summarizeOfficialHybrid } from "@sidebar/ai";
import type { BillRecord } from "@sidebar/core";
import { AppShell, BillPage, chromeStorageAiMode, chromeStorageConsent, markSeen, type CloudOption } from "@sidebar/ui";
import { WEB_URL, db, ensureSignedIn, lookupBill, startFirebase } from "../firebase";
import { DOCKET_HREF, EXT_NAV } from "./nav";

const billId = new URLSearchParams(location.search).get("id") ?? "";

// Hybrid step: the public official summary may go to the cloud, only after the reader's consent.
const cloud: CloudOption = {
  reason: async (textLength) => {
    await startFirebase();
    return cloudReason({ textLength, modelStatus: await getModelStatus() });
  },
  hybrid: async (input) => {
    await startFirebase();
    return summarizeOfficialHybrid(input);
  },
  consent: chromeStorageConsent(),
  aiMode: chromeStorageAiMode(),
};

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

  return (
    <AppShell current="docket" items={EXT_NAV}>
      <BillPage billId={billId} lookupBill={lookupBill} summarize={summarize} cloud={cloud} onLoaded={onLoaded} docketHref={DOCKET_HREF} shareHref={`${WEB_URL}/bill/${billId}`} />
    </AppShell>
  );
}

const root = document.getElementById("root");
if (!root) throw new Error("Bill root element missing");
createRoot(root).render(
  <StrictMode>
    <Page />
  </StrictMode>,
);
