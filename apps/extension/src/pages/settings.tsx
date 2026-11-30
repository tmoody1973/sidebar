import "@sidebar/ui/styles.css";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { AppShell, PlannedPage } from "@sidebar/ui";
import { DOCKET_HREF, EXT_NAV } from "./nav";

const root = document.getElementById("root");
if (!root) throw new Error("Settings root element missing");
createRoot(root).render(
  <StrictMode>
    <AppShell current="settings" items={EXT_NAV}>
      <PlannedPage page="settings" docketHref={DOCKET_HREF} />
    </AppShell>
  </StrictMode>,
);
