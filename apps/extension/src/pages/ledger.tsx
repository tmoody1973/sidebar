import "@sidebar/ui/styles.css";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { LedgerPage } from "@sidebar/ui";
import { ledger } from "../firebase";

const root = document.getElementById("root");
if (!root) throw new Error("Ledger root element missing");
createRoot(root).render(
  <StrictMode>
    <LedgerPage ledger={ledger} />
  </StrictMode>,
);
