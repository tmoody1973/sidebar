import type { SettingsStore } from "./store";

// Stub: the real section is built in its own task of plan 2A.
export function PersonalContext({ settings }: { settings: SettingsStore }) {
  void [settings];
  return (
    <section className="rounded-xl border border-[#E4E7EC] bg-white px-6 py-5">
      <h2 className="text-[17px] font-semibold">Personal context</h2>
    </section>
  );
}
