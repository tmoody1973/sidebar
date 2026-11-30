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

// mockups/Settings.dc.html: the shell's main column, capped at 980 px, one white card per section.
export function SettingsPage({ settings, scope, model, ledger, account }: SettingsPageProps) {
  return (
    <div className="flex w-full max-w-[980px] flex-col gap-5">
      <div>
        <h1 className="font-display text-3xl font-semibold">Settings</h1>
        {scope === "website" && <p className="mt-1 text-sm text-[#475467]">{WEBSITE_SCOPE_LINE}</p>}
      </div>
      <ModelCard settings={settings} model={model} />
      <PrivacyGroup settings={settings} scope={scope} ledger={ledger} />
      <AboutYouGroup settings={settings} />
      <BehaviorGroup settings={settings} scope={scope} />
      <PersonalContext settings={settings} />
      <AccountData scope={scope} account={account} />
    </div>
  );
}
