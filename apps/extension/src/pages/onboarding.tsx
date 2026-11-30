import "@sidebar/ui/styles.css";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { chromeStorageSettings, OnboardingPage } from "@sidebar/ui";
import { DOCKET_HREF } from "./nav";
import { MODEL_DEPS } from "./modelDeps";

const root = document.getElementById("root");
if (!root) throw new Error("Onboarding root element missing");
createRoot(root).render(
  <StrictMode>
    <OnboardingPage settings={chromeStorageSettings()} scope="extension" model={MODEL_DEPS} docketHref={DOCKET_HREF} installUrl={null} install={null} />
  </StrictMode>,
);
