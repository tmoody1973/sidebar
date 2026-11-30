import { Button } from "@heroui/react";
import { LEDGER_SHOWS } from "./articleRows";

// Stories with no bill number: nothing leaves the device until the reader asks (Tarik's call, 2026-11-28 —
// the automatic search sent words like "NFL player contract" for a sports story).
// `lookedUp`: bill numbers were found and sent for lookup but none matched, so "nothing has left your device" would be false.
// `nothingSent`: this article's rows are known and show that nothing left the device since the panel opened. When an
// earlier search or read sent something for it (or that is not known), the prompt points to the ledger instead.
// `cloudSearch`: with no on-device model the search
// would send part of the article to the cloud (after its own consent card), so "never the article" would be false.
export function NoNumberPrompt({ onSearch, lookedUp, nothingSent, cloudSearch = false }: { onSearch: () => void; lookedUp: boolean; nothingSent: boolean; cloudSearch?: boolean }) {
  return (
    <section className="flex flex-col gap-2.5 rounded-xl border border-[#E4E7EC] bg-white p-4">
      <h2 className="text-base font-semibold leading-snug">No bill number found in this story</h2>
      <p className="text-sm leading-relaxed text-[#344054]">
        {lookedUp
          ? "Sidebar found possible bill numbers but could not match any to an official record, so none is shown."
          : `Sidebar read this story on your device and found no bill cited by number. ${nothingSent ? "Nothing has left your device." : LEDGER_SHOWS}`}
      </p>
      <p className="text-sm leading-relaxed text-[#344054]">
        {cloudSearch
          ? "Sidebar can look for related bills in the official records. Without the on-device model, finding the story's topic means sending part of the article to the cloud, so Sidebar will ask you first."
          : "Sidebar can look for related bills in the official records. It sends only a few search words chosen on your device, plus member ID numbers for any lawmakers it recognizes — never the article."}
      </p>
      <Button className="min-h-11 self-start" onPress={onSearch}>Look for related bills</Button>
    </section>
  );
}
