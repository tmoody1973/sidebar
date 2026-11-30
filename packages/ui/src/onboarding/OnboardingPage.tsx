import type { ModelSetupDeps } from "../model/useModelSetup";
import type { SettingsScope } from "../settings/SettingsPage";
import type { SettingsStore } from "../settings/store";

export interface OnboardingPageProps {
  settings: SettingsStore;
  scope: SettingsScope;
  model: ModelSetupDeps;
  docketHref: string;
  // The Chrome Web Store listing, or null until it exists (decision D7a).
  installUrl: string | null;
}

// Stub: the page is built in Task 5 of plan 2A.
export function OnboardingPage({ docketHref }: OnboardingPageProps) {
  return (
    <main className="mx-auto max-w-[1040px] px-6 py-10">
      <h1 className="font-display text-4xl font-semibold">The law behind the news, read privately.</h1>
      <a href={docketHref}>Go to my docket</a>
    </main>
  );
}
