import { SettingRow } from "../AiModeControl";
import type { SettingsScope } from "./SettingsPage";
import type { SettingsStore } from "./store";
import { useDeviceSetting } from "./useDeviceSetting";

const WHEN = [
  { value: "click", text: "Only when clicked" },
  { value: "approved-sites", text: "Automatically on approved sites" },
] as const;
const ALERTS = [
  { value: "off", text: "Off" },
  { value: "weekly", text: "Weekly digest" },
  { value: "moves", text: "When a bill moves" },
] as const;

// NEW WORDING for the owner to review (plan 2A, D2a).
const WHEN_NOTE_WEBSITE = "Set in the Sidebar extension.";
const WHEN_NOTE_EXTENSION = "Automatic reading is not built yet.";
const ALERTS_NOTE = "Not built yet.";

// mockups/Settings.dc.html, group "Behavior": When to run, Alerts.
export function BehaviorGroup({ settings, scope }: { settings: SettingsStore; scope: SettingsScope }) {
  const when = useDeviceSetting(settings, "whenToRun");
  const alerts = useDeviceSetting(settings, "alerts");
  return (
    <section aria-labelledby="behavior-heading" className="flex flex-col rounded-xl border border-[#E4E7EC] bg-white px-6 py-5">
      <h2 id="behavior-heading" className="mb-1 text-[17px] font-semibold">Behavior</h2>
      <SettingRow
        label="When to run"
        help="Sidebar reads a page only when this allows it."
        options={WHEN}
        value={when.value}
        note={when.note}
        detail={scope === "website" ? WHEN_NOTE_WEBSITE : WHEN_NOTE_EXTENSION}
        disabledValues={scope === "website" ? ["click", "approved-sites"] : ["approved-sites"]}
        onChange={when.choose}
      />
      <SettingRow label="Alerts" help="When a watched bill or topic changes." options={ALERTS} value={alerts.value} note={alerts.note} detail={ALERTS_NOTE} disabledValues={["weekly", "moves"]} onChange={alerts.choose} />
    </section>
  );
}
