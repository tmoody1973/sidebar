// Preview entry for the landing page (see vite.config.ts beside it). Deep import: the page is not yet exported
// from @sidebar/ui's index, which the website-shell builder will do when it wires the route.
import "@sidebar/ui/styles.css";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { LandingPage } from "../../../packages/ui/src/landing/LandingPage";

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <LandingPage appHref="https://sidebar-law.web.app/" installHref="#try" repoHref="https://github.com/tmoody1973/sidebar" ledgerHref="https://sidebar-law.web.app/ledger" />
  </StrictMode>,
);
