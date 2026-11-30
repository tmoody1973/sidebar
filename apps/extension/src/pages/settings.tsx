import "@sidebar/ui/styles.css";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { AppShell, chromeStorageSettings, SettingsPage } from "@sidebar/ui";
import { deleteMyData, exportMyData } from "../account";
import { ledger, openOnTheWeb } from "../firebase";
import { DOCKET_HREF, EXT_NAV } from "./nav";
import { MODEL_DEPS } from "./modelDeps";

const settings = chromeStorageSettings();

const root = document.getElementById("root");
if (!root) throw new Error("Settings root element missing");
createRoot(root).render(
  <StrictMode>
    <AppShell current="settings" items={EXT_NAV}>
      <SettingsPage
        settings={settings}
        scope="extension"
        model={MODEL_DEPS}
        ledger={ledger}
        account={{
          user: null,
          signInWithGoogle: null,
          signOut: null,
          openOnTheWeb: () => void openOnTheWeb().catch((error: unknown) => console.error("Could not open the web app", error)),
          exportData: exportMyData,
          deleteEverything: deleteMyData,
          onDeleted: () => location.assign(`${DOCKET_HREF}?deleted=1`),
        }}
      />
    </AppShell>
  </StrictMode>,
);
