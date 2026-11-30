import { useState } from "react";
import { SettingRow } from "../AiModeControl";
import { LocationDialog } from "./LocationDialog";
import type { Location, SettingsStore } from "./store";
import { useDeviceSetting } from "./useDeviceSetting";

const VIEWS = [
  { value: "citizen", text: "Citizen" },
  { value: "journalist", text: "Journalist" },
  { value: "student", text: "Student" },
] as const;
const LEVELS = [
  { value: "plain", text: "Plain" },
  { value: "standard", text: "Standard" },
  { value: "detailed", text: "Detailed" },
] as const;
const CHANGE = [{ value: "change", text: "Change" }] as const;

// NEW WORDING for the owner to review (plan 2A, D2a): why an option cannot be chosen yet, and what will use it.
export const VIEW_NOTE = "Not built yet. Panels will use this to choose what shows first.";
const LEVEL_NOTE = "Not built yet. The bill page will use this for its summaries.";
const LOCATION_NOTE = "Not used yet. Take action will use it to show your legislators.";

// "Wisconsin, WI-4", "Wisconsin · Senate 7", "Not set." Typed by the reader; nothing is looked up.
export function locationLabel(l: Location | null): string {
  if (l === null) return "Not set.";
  const parts = [l.congressional === null ? "Wisconsin" : `Wisconsin, WI-${l.congressional}`];
  if (l.stateSenate !== null) parts.push(`Senate ${l.stateSenate}`);
  if (l.assembly !== null) parts.push(`Assembly ${l.assembly}`);
  return parts.join(" · ");
}

// mockups/Settings.dc.html, group "About you": View, Reading level, Location.
export function AboutYouGroup({ settings }: { settings: SettingsStore }) {
  const view = useDeviceSetting(settings, "view");
  const level = useDeviceSetting(settings, "readingLevel");
  const location = useDeviceSetting(settings, "location");
  const [open, setOpen] = useState(false);
  const label = locationLabel(location.value);
  return (
    <section aria-labelledby="about-heading" className="flex flex-col rounded-xl border border-[#E4E7EC] bg-white px-6 py-5">
      <h2 id="about-heading" className="mb-1 text-[17px] font-semibold">About you</h2>
      <SettingRow label="View" help="Changes which panels show first." options={VIEWS} value={view.value} note={view.note} detail={VIEW_NOTE} disabledValues={["journalist", "student"]} onChange={view.choose} />
      <SettingRow label="Reading level" help="For summaries and explanations." options={LEVELS} value={level.value} note={level.note} detail={LEVEL_NOTE} disabledValues={["plain", "detailed"]} onChange={level.choose} />
      <SettingRow
        label="Location"
        help={`Used to show your legislators. ${label}${label.endsWith(".") ? "" : "."}`}
        options={CHANGE}
        value={null}
        note={location.note}
        detail={LOCATION_NOTE}
        onChange={() => setOpen(true)}
      />
      <LocationDialog
        isOpen={open}
        current={location.value}
        onCancel={() => setOpen(false)}
        onSave={(next) => {
          setOpen(false);
          location.choose(next);
        }}
      />
    </section>
  );
}
