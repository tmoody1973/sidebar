import type { Ledger } from "@sidebar/core";
import type { SettingsScope } from "./SettingsPage";
import type { SettingsStore } from "./store";

// Stub: the real section is built in its own task of plan 2A.
export function PrivacyGroup({ settings, scope, ledger }: { settings: SettingsStore; scope: SettingsScope; ledger: Ledger }) {
  void [settings, scope, ledger];
  return (
    <section className="rounded-xl border border-[#E4E7EC] bg-white px-6 py-5">
      <h2 className="text-[17px] font-semibold">Privacy and AI</h2>
    </section>
  );
}
