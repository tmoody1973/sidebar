import type { AccountProps } from "./account";
import type { SettingsScope } from "./SettingsPage";

// Stub: the real section is built in its own task of plan 2A.
export function AccountData({ scope, account }: { scope: SettingsScope; account: AccountProps }) {
  void [scope, account];
  return (
    <section className="rounded-xl border border-[#E4E7EC] bg-white px-6 py-5">
      <h2 className="text-[17px] font-semibold">Account and data</h2>
    </section>
  );
}
