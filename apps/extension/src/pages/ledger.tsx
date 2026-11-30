import "@sidebar/ui/styles.css";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { AppShell, LedgerPage } from "@sidebar/ui";
import { ledger } from "../firebase";
import { EXT_NAV } from "./nav";

const root = document.getElementById("root");
if (!root) throw new Error("Ledger root element missing");
createRoot(root).render(
  <StrictMode>
    <AppShell current="ledger" items={EXT_NAV}>
      <LedgerPage ledger={ledger} />
    </AppShell>
  </StrictMode>,
);
