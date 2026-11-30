import { useId, useState } from "react";
import { Button, Checkbox, CheckboxGroup, Label } from "@heroui/react";
import { LEDGER_SHOWS } from "./articleRows";
import { PLACES, type Place } from "./related";

const PLACE_LABEL: Record<Place, string> = { wi: "Wisconsin Legislature", us: "Congress" };

// Stories with no bill number: nothing leaves the device until the reader asks (Tarik's call, 2026-11-28 —
// the automatic search sent words like "NFL player contract" for a sports story).
// `lookedUp`: bill numbers were found and sent for lookup but none matched, so "nothing has left your device" would be false.
// `nothingSent`: this article's rows are known and show that nothing left the device since the panel opened. When an
// earlier search or read sent something for it (or that is not known), the prompt points to the ledger instead.
// `cloudSearch`: with no on-device model the search
// would send part of the article to the cloud (after its own consent card), so "never the article" would be false.
// Where to search (decision 022): initialPlaces (both unless the reader chose otherwise for this article, e.g. before
// "Stay on-device"); onSearch gets the ticked ones in wi, us order.
export function NoNumberPrompt({ onSearch, lookedUp, nothingSent, cloudSearch = false, initialPlaces = PLACES }: {
  onSearch: (places: Place[]) => void;
  lookedUp: boolean;
  nothingSent: boolean;
  cloudSearch?: boolean;
  initialPlaces?: readonly Place[];
}) {
  const [places, setPlaces] = useState<Place[]>(() => PLACES.filter((p) => initialPlaces.includes(p)));
  const hintId = useId();
  const none = places.length === 0;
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
          : "Sidebar can look for related bills in the official records. It sends only a few search words and up to two policy-area names chosen on your device, plus member ID numbers for any lawmakers it recognizes — never the article."}
      </p>
      <CheckboxGroup name="places" value={places} onChange={(v) => setPlaces(PLACES.filter((p) => v.includes(p)))} className="flex flex-col">
        <Label className="text-sm font-semibold text-[#101828]">Search in</Label>
        {/* One row when both fit, wrapping when they do not; each target stays at least 44 px tall. */}
        <div className="flex flex-wrap gap-x-4">
          {PLACES.map((p) => (
            <Checkbox key={p} value={p}>
              <Checkbox.Content className="min-h-11 items-center gap-2.5">
                <Checkbox.Control>
                  <Checkbox.Indicator />
                </Checkbox.Control>
                <Label className="text-sm text-[#344054]">{PLACE_LABEL[p]}</Label>
              </Checkbox.Content>
            </Checkbox>
          ))}
        </div>
      </CheckboxGroup>
      {/* Always in the page, so the hint is announced when the last box is unticked; empty (and out of the layout) otherwise. */}
      <p id={hintId} role="status" className={none ? "text-sm leading-relaxed text-[#344054]" : "sr-only"}>{none ? "Choose at least one place to search." : ""}</p>
      <Button className="min-h-11 self-start" isDisabled={none} aria-describedby={none ? hintId : undefined} onPress={() => onSearch(places)}>Look for related bills</Button>
    </section>
  );
}
