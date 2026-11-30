// "Add bill by number": a typed number is parsed against the bill-number pattern, then resolved through the
// official lookup before anything is saved (CLAUDE.md rule 4). Nothing unverified reaches the docket.
import { congressForDate, displayNumber, findBillCandidates, formatBillId, ordinal, parseBillId, wiSessionForDate, type BillRecord, type Candidate } from "@sidebar/core";

export type ParsedNumber = { ok: true; billId: string; label: string } | { ok: false; message: string };

export type AddResult =
  | { kind: "saved"; record: BillRecord; message: string }
  | { kind: "invalid" | "already" | "not-found" | "error"; message: string };

export interface AddDeps {
  now: Date;
  savedIds: ReadonlySet<string>;
  lookupBill(id: string): Promise<BillRecord>;
  addBill(r: BillRecord): Promise<void>;
}

const EMPTY = "Enter a bill number, such as H.R. 1234 or AB 50.";
const NO_NUMBER = "That does not look like a bill number. Try H.R. 1234, S. 456, AB 50 or SB 301.";
const SEVERAL = "Enter one bill number at a time.";
const LEFTOVER = /^[\s.,;:!?()'"\-–]*$/;

// The article patterns are case-sensitive ("HR", "Senate Bill"); a reader types any case, so retry with the usual casings.
function candidatesIn(text: string): { source: string; found: Candidate[] } {
  const forms = [text, text.toUpperCase(), text.toLowerCase().replace(/\b[a-z]/g, (c) => c.toUpperCase())];
  for (const source of forms) {
    const found = findBillCandidates(source);
    if (found.length > 0) return { source, found };
  }
  return { source: text, found: [] };
}

export function parseTypedNumber(text: string, now: Date): ParsedNumber {
  if (text.trim() === "") return { ok: false, message: EMPTY };
  const { source, found } = candidatesIn(text);
  if (found.length > 1) return { ok: false, message: SEVERAL };
  const c = found[0];
  if (!c) return { ok: false, message: NO_NUMBER };
  if (!LEFTOVER.test(source.slice(0, c.index) + source.slice(c.index + c.raw.length))) return { ok: false, message: NO_NUMBER };
  if (c.ambiguous) {
    const [name, us, wi] = c.type === "sjr" ? ["Senate Joint Resolution", "S.J.Res.", "SJR"] : ["Senate Bill", "S.", "SB"];
    return { ok: false, message: `${name} ${c.number} can mean Congress or Wisconsin. Write ${us} ${c.number} for Congress or ${wi} ${c.number} for Wisconsin.` };
  }
  const session = c.jurisdiction === "us" ? congressForDate(now) : wiSessionForDate(now);
  const billId = formatBillId({ jurisdiction: c.jurisdiction, congressOrSession: session, type: c.type, number: c.number });
  if (!parseBillId(billId)) return { ok: false, message: NO_NUMBER };
  const number = displayNumber(c);
  const label = c.jurisdiction === "us" ? `${number}, ${ordinal(session)} Congress` : `${number}, Wisconsin ${session}–${session + 1} session`;
  return { ok: true, billId, label };
}

function lookupFailure(error: unknown, label: string): AddResult {
  const code = typeof error === "object" && error !== null && "code" in error ? String((error as { code: unknown }).code) : "";
  if (code === "functions/not-found") return { kind: "not-found", message: `The official record has no ${label}. Check the number.` };
  if (code === "functions/resource-exhausted") return { kind: "error", message: "Too many lookups for now. Nothing was saved. Try again in a few minutes." };
  return { kind: "error", message: "Could not reach the official record. Nothing was saved. Try again." };
}

export async function addByNumber(text: string, d: AddDeps): Promise<AddResult> {
  const parsed = parseTypedNumber(text, d.now);
  if (!parsed.ok) return { kind: "invalid", message: parsed.message };
  if (d.savedIds.has(parsed.billId)) return { kind: "already", message: `${parsed.label} is already in your docket.` };
  let record: BillRecord;
  try {
    record = await d.lookupBill(parsed.billId);
  } catch (error) {
    return lookupFailure(error, parsed.label);
  }
  // The record must be the bill that was asked for; anything else is not an official answer to this number.
  if (record.billId !== parsed.billId) return lookupFailure(null, parsed.label);
  try {
    await d.addBill(record);
  } catch {
    return { kind: "error", message: "Found the bill, but could not save it. Try again." };
  }
  return { kind: "saved", record, message: `Saved ${record.displayNumber}. Only the bill number was sent.` };
}
