import { describe, expect, it, vi } from "vitest";
import type { BillRecord } from "@sidebar/core";
import { addByNumber, parseTypedNumber } from "../src/docket/addBill";

const NOW = new Date(2026, 10, 30);
const record = (billId: string): BillRecord => ({ billId, displayNumber: "X 1" }) as BillRecord;
const code = (c: string) => Object.assign(new Error(c), { code: c });

describe("parseTypedNumber", () => {
  it.each([
    ["hr1234", "us-119-hr-1234"],
    ["H. R. 1234", "us-119-hr-1234"],
    ["H.R. 1234.", "us-119-hr-1234"],
    ["AB50", "wi-2025-ab-50"],
    ["  S. 456 ", "us-119-s-456"],
    ["  s. 456 ", "us-119-s-456"],
    ["SB 301", "wi-2025-sb-301"],
  ])("reads %j", (text, id) => {
    expect(parseTypedNumber(text, NOW)).toMatchObject({ ok: true, billId: id });
  });

  it("labels the session", () => {
    expect(parseTypedNumber("H.R. 1234", NOW)).toMatchObject({ label: "H.R. 1234, 119th Congress" });
    expect(parseTypedNumber("AB 50", NOW)).toMatchObject({ label: "AB 50, Wisconsin 2025–2026 session" });
  });

  const NO_NUMBER = "That does not look like a bill number. Try H.R. 1234, S. 456, AB 50 or SB 301.";
  it.each([
    ["", "Enter a bill number, such as H.R. 1234 or AB 50."],
    ["   ", "Enter a bill number, such as H.R. 1234 or AB 50."],
    ["insulin", NO_NUMBER],
    ["H.R. 0", NO_NUMBER],
    ["H.R. 1234 insulin", NO_NUMBER],
    ["H.R. 1234 and S. 5", "Enter one bill number at a time."],
    ["Senate Bill 12", "Senate Bill 12 can mean Congress or Wisconsin. Write S. 12 for Congress or SB 12 for Wisconsin."],
  ])("refuses %j", (text, message) => {
    expect(parseTypedNumber(text, NOW)).toEqual({ ok: false, message });
  });
});

describe("addByNumber", () => {
  const base = () => ({ now: NOW, savedIds: new Set<string>(), lookupBill: vi.fn(async (id: string) => record(id)), addBill: vi.fn(async (_r: BillRecord) => {}) });

  it("looks up the official record, then saves it", async () => {
    const d = base();
    const r = await addByNumber("H.R. 5", d);
    expect(d.lookupBill).toHaveBeenCalledWith("us-119-hr-5");
    expect(d.addBill).toHaveBeenCalledWith(record("us-119-hr-5"));
    expect(r).toMatchObject({ kind: "saved", message: "Saved X 1. Only the bill number was sent." });
  });

  it("does not look up or save a number that does not parse", async () => {
    const d = base();
    expect(await addByNumber("insulin", d)).toMatchObject({ kind: "invalid" });
    expect(d.lookupBill).not.toHaveBeenCalled();
    expect(d.addBill).not.toHaveBeenCalled();
  });

  it("does not look up an already saved bill", async () => {
    const d = { ...base(), savedIds: new Set(["wi-2025-ab-50"]) };
    const r = await addByNumber("AB 50", d);
    expect(r).toEqual({ kind: "already", message: "AB 50, Wisconsin 2025–2026 session is already in your docket." });
    expect(d.lookupBill).not.toHaveBeenCalled();
    expect(d.addBill).not.toHaveBeenCalled();
  });

  it.each([
    ["functions/not-found", "not-found", "The official record has no S. 999, 119th Congress. Check the number."],
    ["functions/resource-exhausted", "error", "Too many lookups for now. Nothing was saved. Try again in a few minutes."],
    ["functions/internal", "error", "Could not reach the official record. Nothing was saved. Try again."],
  ])("maps %s", async (c, kind, message) => {
    const d = { ...base(), lookupBill: vi.fn(async (_id: string): Promise<BillRecord> => Promise.reject(code(c))) };
    expect(await addByNumber("S. 999", d)).toEqual({ kind, message });
    expect(d.addBill).not.toHaveBeenCalled();
  });

  it("treats a record for a different bill as an unresolved lookup", async () => {
    const d = { ...base(), lookupBill: vi.fn(async (_id: string) => record("us-119-hr-6")) };
    expect(await addByNumber("H.R. 5", d)).toMatchObject({ kind: "error" });
    expect(d.addBill).not.toHaveBeenCalled();
  });

  it("reports a save that fails", async () => {
    const d = { ...base(), addBill: vi.fn(async (_r: BillRecord): Promise<void> => Promise.reject(new Error("rules"))) };
    expect(await addByNumber("H.R. 5", d)).toEqual({ kind: "error", message: "Found the bill, but could not save it. Try again." });
  });
});
