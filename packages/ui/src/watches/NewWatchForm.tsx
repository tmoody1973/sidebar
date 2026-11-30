import { useState, type FormEvent } from "react";
import { Button, Input, Label, ListBox, Select, TextField } from "@heroui/react";
import { parseWatchKeywords, WHERE_LABEL, type Member, type WatchWhere } from "@sidebar/core";

export interface CreateWatchInput { keywords: string[]; where: WatchWhere; from: "typed" | "article" }
export interface CreateWatchResult { watchId: string; matches: number; existing: boolean }

export interface NewWatchFormProps {
  members: readonly Member[];
  createWatch(input: CreateWatchInput): Promise<CreateWatchResult>;
  onCreated(result: CreateWatchResult, keywords: string[]): void;
}

const HELP_ID = "watch-help";
const ERROR_ID = "watch-error";
const GENERIC_FAILURE = "Could not create the watch. Nothing was saved. Try again.";
const WHERES: readonly WatchWhere[] = ["both", "us", "wi"];
// The server's own words are shown for these two refusals (a phrase it will not take, or a cap); anything else is a failure to reach it.
const SHOWN_CODES = ["functions/invalid-argument", "functions/resource-exhausted"];

function failureMessage(error: unknown): string {
  const e = error as { code?: unknown; message?: unknown } | null;
  return typeof e?.code === "string" && SHOWN_CODES.includes(e.code) && typeof e.message === "string" ? e.message : GENERIC_FAILURE;
}

export function NewWatchForm({ members, createWatch, onCreated }: NewWatchFormProps) {
  const [text, setText] = useState("");
  const [where, setWhere] = useState<WatchWhere>("both");
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    const words = parseWatchKeywords(text, members);
    if (!words.ok) return setError(words.message);
    setError(null);
    setPending(true);
    try {
      const result = await createWatch({ keywords: words.keywords, where, from: "typed" });
      setText("");
      onCreated(result, words.keywords);
    } catch (failure) {
      if (failureMessage(failure) === GENERIC_FAILURE) console.error("Create watch failed", failure);
      setError(failureMessage(failure));
    } finally {
      setPending(false);
    }
  };

  return (
    <section aria-label="New watch" className="flex flex-col gap-2 rounded-xl border border-[#E4E7EC] bg-white px-5 py-4">
      <form onSubmit={(e) => void submit(e)} noValidate className="flex flex-wrap items-end gap-2">
        <TextField value={text} onChange={setText} isInvalid={error !== null} aria-describedby={error ? `${ERROR_ID} ${HELP_ID}` : HELP_ID} className="flex flex-[2_1_260px] flex-col gap-1.5">
          <Label className="text-[13px] font-medium">Keywords</Label>
          <Input placeholder="e.g. school funding, voucher" className="h-11 min-h-11 rounded-lg border border-[#D0D5DD] bg-white px-3 text-sm" />
        </TextField>
        <Select value={where} onChange={(key) => setWhere(WHERES.find((w) => w === String(key)) ?? "both")} className="flex-[1_1_180px] gap-1.5">
          <Label className="text-[13px] font-medium">Where</Label>
          <Select.Trigger className="h-11 min-h-11 justify-between rounded-lg border border-[#D0D5DD] bg-white px-3 text-sm shadow-none">
            <Select.Value className="text-sm" />
            <Select.Indicator />
          </Select.Trigger>
          <Select.Popover>
            <ListBox>
              {WHERES.map((w) => (
                <ListBox.Item key={w} id={w} textValue={WHERE_LABEL[w]} className="min-h-11">
                  {WHERE_LABEL[w]}
                  <ListBox.ItemIndicator />
                </ListBox.Item>
              ))}
            </ListBox>
          </Select.Popover>
        </Select>
        <Button type="submit" variant="primary" isPending={pending} className="h-11 min-h-11 rounded-lg px-4 text-sm font-semibold">
          {pending ? "Checking the official records…" : "Create watch"}
        </Button>
      </form>
      {error && <p id={ERROR_ID} role="alert" className="text-[13px] text-[#B42318]">{error}</p>}
      <p id={HELP_ID} className="text-[13px] text-[#475467]">
        Saved to your Sidebar account and checked against official records every night. Nothing about what you read is saved with them.
      </p>
    </section>
  );
}
