import { useState, type FormEvent } from "react";
import { Button, Description, FieldError, Input, Label, Modal, TextField } from "@heroui/react";
import { congressForDate, ordinal, wiSessionForDate, type BillRecord } from "@sidebar/core";
import { addByNumber } from "./addBill";

interface AddBillDialogProps {
  isOpen: boolean;
  onOpenChange(open: boolean): void;
  now: Date;
  savedIds: ReadonlySet<string>;
  lookupBill(billId: string): Promise<BillRecord>;
  addBill(record: BillRecord): Promise<void>;
  onSaved(record: BillRecord, message: string): void;
}

export function AddBillDialog({ isOpen, onOpenChange, now, savedIds, lookupBill, addBill, onSaved }: AddBillDialogProps) {
  const [text, setText] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const congress = ordinal(congressForDate(now));
  const session = wiSessionForDate(now);

  const close = (open: boolean) => {
    if (pending && !open) return;
    if (!open) {
      setText("");
      setError(null);
    }
    onOpenChange(open);
  };

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setPending(true);
    setError(null);
    const result = await addByNumber(text, { now, savedIds, lookupBill, addBill });
    setPending(false);
    if (result.kind === "saved") {
      setText("");
      onOpenChange(false);
      onSaved(result.record, result.message);
    } else {
      setError(result.message);
    }
  };

  return (
    <Modal.Backdrop isOpen={isOpen} onOpenChange={close}>
      <Modal.Container>
        <Modal.Dialog className="sm:max-w-[440px]">
          <form onSubmit={(e) => void submit(e)} noValidate>
            <Modal.Header>
              <Modal.Heading className="font-display text-xl font-semibold">Add bill by number</Modal.Heading>
            </Modal.Header>
            <Modal.Body className="p-1">
              <TextField value={text} onChange={setText} isInvalid={error !== null} autoFocus fullWidth>
                <Label>Bill number</Label>
                <Input placeholder="H.R. 1234 or AB 50" className="min-h-11" />
                <Description>{`Sidebar checks the official record for the current session: the ${congress} Congress or the ${session}–${session + 1} Wisconsin session.`}</Description>
                <FieldError>{error}</FieldError>
              </TextField>
            </Modal.Body>
            <Modal.Footer>
              <Button variant="secondary" isDisabled={pending} onPress={() => close(false)} className="h-11 min-h-11">
                Cancel
              </Button>
              <Button type="submit" variant="primary" isPending={pending} className="h-11 min-h-11 font-semibold">
                {pending ? "Checking the official record…" : "Add to docket"}
              </Button>
            </Modal.Footer>
          </form>
        </Modal.Dialog>
      </Modal.Container>
    </Modal.Backdrop>
  );
}
