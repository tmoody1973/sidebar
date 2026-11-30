import type { ModelSetupDeps } from "../model/useModelSetup";
import type { SettingsStore } from "./store";

// Stub: the real section is built in its own task of plan 2A.
export function ModelCard({ settings, model }: { settings: SettingsStore; model: ModelSetupDeps }) {
  void [settings, model];
  return (
    <section className="rounded-xl border border-[#E4E7EC] bg-white px-6 py-5">
      <h2 className="text-[17px] font-semibold">On-device model</h2>
    </section>
  );
}
