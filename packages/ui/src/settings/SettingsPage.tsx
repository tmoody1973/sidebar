import { useCallback, useEffect, useState } from "react";
import { Alert, Button, Skeleton } from "@heroui/react";
import type { Ledger } from "@sidebar/core";
import type { ModelSetupDeps } from "../model/useModelSetup";
import { AboutYouGroup } from "./AboutYouGroup";
import type { AccountProps } from "./account";
import { AccountData } from "./AccountData";
import { BehaviorGroup } from "./BehaviorGroup";
import { ModelCard } from "./ModelCard";
import { PersonalContext } from "./PersonalContext";
import { PrivacyGroup } from "./PrivacyGroup";
import type { SettingsStore } from "./store";

export type SettingsScope = "website" | "extension";

export interface SettingsPageProps {
  settings: SettingsStore;
  scope: SettingsScope;
  model: ModelSetupDeps;
  ledger: Ledger;
  account: AccountProps;
}

export const WEBSITE_SCOPE_LINE = "These settings apply to this website on this computer. The Sidebar extension has its own; open them from the panel.";
// NEW WORDING (plan 2A, "Four states"): the page's loading line and the unusable-store alert.
export const LOADING_LINE = "Reading your settings on this device…";
export const STORE_UNUSABLE = "Could not read your settings on this device. Nothing was changed.";

// Is this device's store usable at all? One read decides: loading, ready, or unusable (blocked storage). A single
// setting that cannot be read later is still handled by its own row.
function useStoreProbe(settings: SettingsStore) {
  const [state, setState] = useState<"loading" | "ready" | "unusable">("loading");
  const probe = useCallback(() => {
    setState("loading");
    settings
      .get("aiMode")
      .then(() => setState("ready"))
      .catch((error: unknown) => {
        console.error("Could not read the device settings", error);
        setState("unusable");
      });
  }, [settings]);
  useEffect(probe, [probe]);
  return { state, retry: probe };
}

function Loading() {
  return (
    <div aria-busy="true" className="flex flex-col gap-5">
      <p role="status" className="text-sm text-[#344054]">{LOADING_LINE}</p>
      <Skeleton data-skeleton className="h-[120px] w-full rounded-xl" />
      {[0, 1, 2].map((n) => (
        <div key={n} className="flex flex-col gap-3 rounded-xl border border-[#E4E7EC] bg-white px-6 py-5">
          <Skeleton data-skeleton className="h-5 w-40 rounded" />
          <Skeleton data-skeleton className="h-[72px] w-full rounded-lg" />
          <Skeleton data-skeleton className="h-[72px] w-full rounded-lg" />
        </div>
      ))}
    </div>
  );
}

// mockups/Settings.dc.html: the shell's main column, capped at 980 px, one white card per section.
export function SettingsPage({ settings, scope, model, ledger, account }: SettingsPageProps) {
  const { state, retry } = useStoreProbe(settings);
  return (
    <div className="flex w-full max-w-[980px] flex-col gap-5">
      <div>
        <h1 className="font-display text-3xl font-semibold">Settings</h1>
        {scope === "website" && <p className="mt-1 text-sm text-[#475467]">{WEBSITE_SCOPE_LINE}</p>}
      </div>
      {state === "loading" && <Loading />}
      {state === "unusable" && (
        <Alert status="danger" role="alert">
          <Alert.Content>
            <Alert.Description>{STORE_UNUSABLE}</Alert.Description>
            <Button variant="secondary" onPress={retry} className="mt-2 h-11 min-h-11 self-start font-semibold">Retry</Button>
          </Alert.Content>
        </Alert>
      )}
      {state === "ready" && (
        <>
          <ModelCard settings={settings} model={model} />
          <PrivacyGroup settings={settings} scope={scope} ledger={ledger} />
          <AboutYouGroup settings={settings} />
          <BehaviorGroup settings={settings} scope={scope} />
          <PersonalContext settings={settings} />
          <AccountData scope={scope} account={account} />
        </>
      )}
    </div>
  );
}
