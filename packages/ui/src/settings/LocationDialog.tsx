import { useEffect, useState } from "react";
import { Button, Label, ListBox, Modal, Select } from "@heroui/react";
import type { Location } from "./store";

const NONE = "none";
const TRIGGER = "h-11 min-h-11 w-full min-w-[160px] justify-between gap-2 rounded-lg border border-[#D0D5DD] bg-white px-3 text-sm shadow-none";

type Draft = { congressional: string; stateSenate: string; assembly: string };
const toDraft = (l: Location | null): Draft => ({
  congressional: String(l?.congressional ?? NONE),
  stateSenate: String(l?.stateSenate ?? NONE),
  assembly: String(l?.assembly ?? NONE),
});
const toNumber = (key: string): number | null => (key === NONE ? null : Number(key));

function Field({ label, items, value, onChange }: { label: string; items: readonly { id: string; text: string }[]; value: string; onChange: (id: string) => void }) {
  const text = items.find((i) => i.id === value)?.text ?? "";
  return (
    <Select value={value} onChange={(key) => onChange(String(key))} fullWidth className="flex flex-col gap-1.5">
      <Label className="text-[13px] font-medium">{label}</Label>
      <Select.Trigger className={TRIGGER}>
        <Select.Value className="text-sm">{() => text}</Select.Value>
        <Select.Indicator />
      </Select.Trigger>
      <Select.Popover>
        <ListBox>
          {items.map((i) => (
            <ListBox.Item key={i.id} id={i.id} textValue={i.text} className="min-h-11">
              {i.text}
              <ListBox.ItemIndicator />
            </ListBox.Item>
          ))}
        </ListBox>
      </Select.Popover>
    </Select>
  );
}

const range = (max: number) => [{ id: NONE, text: "Not set" }, ...Array.from({ length: max }, (_, i) => ({ id: String(i + 1), text: String(i + 1) }))];
const STATES = [{ id: "WI", text: "Wisconsin" }] as const;
const HOUSE = range(8);
const SENATE = range(33);
const ASSEMBLY = range(99);

// NEW WORDING for the owner to review: the dialog's title and Save. Typed by the reader, no lookup, no request (plan 2A).
export function LocationDialog({ isOpen, current, onSave, onCancel }: { isOpen: boolean; current: Location | null; onSave: (l: Location) => void; onCancel: () => void }) {
  const [draft, setDraft] = useState<Draft>(() => toDraft(current));
  useEffect(() => {
    if (isOpen) setDraft(toDraft(current));
  }, [isOpen, current]);
  const set = (key: keyof Draft) => (id: string) => setDraft((d) => ({ ...d, [key]: id }));
  return (
    <Modal.Backdrop isOpen={isOpen} onOpenChange={(open) => !open && onCancel()}>
      <Modal.Container>
        <Modal.Dialog className="sm:max-w-[440px]">
          <Modal.Header>
            <Modal.Heading className="font-display text-xl font-semibold">Your location</Modal.Heading>
          </Modal.Header>
          <Modal.Body className="flex flex-col gap-3 p-1">
            <Field label="State" items={STATES} value="WI" onChange={() => undefined} />
            <Field label="U.S. House district" items={HOUSE} value={draft.congressional} onChange={set("congressional")} />
            <Field label="State Senate district" items={SENATE} value={draft.stateSenate} onChange={set("stateSenate")} />
            <Field label="Assembly district" items={ASSEMBLY} value={draft.assembly} onChange={set("assembly")} />
          </Modal.Body>
          <Modal.Footer>
            <Button variant="secondary" onPress={onCancel} className="h-11 min-h-11">Cancel</Button>
            <Button
              variant="primary"
              onPress={() => onSave({ state: "WI", congressional: toNumber(draft.congressional), stateSenate: toNumber(draft.stateSenate), assembly: toNumber(draft.assembly) })}
              className="h-11 min-h-11 font-semibold"
            >
              Save
            </Button>
          </Modal.Footer>
        </Modal.Dialog>
      </Modal.Container>
    </Modal.Backdrop>
  );
}
