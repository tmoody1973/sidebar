import { describe, expect, it } from "vitest";
import type { LedgerRow } from "@sidebar/core";
import { ledgerCsv, ledgerTime, whereWord } from "../src/ledger/format";

const now = new Date(2026, 10, 30, 12);

describe("ledgerTime", () => {
  it("shows only the time for today", () => {
    expect(ledgerTime(new Date(2026, 10, 30, 9, 42).getTime(), now)).toEqual({ day: null, time: "9:42 AM" });
  });
  it("adds the day for an earlier date this year", () => {
    expect(ledgerTime(new Date(2026, 10, 28, 16, 15).getTime(), now)).toEqual({ day: "Nov 28", time: "4:15 PM" });
  });
  it("adds the year for another year", () => {
    expect(ledgerTime(new Date(2025, 10, 28, 16, 15).getTime(), now).day).toBe("Nov 28, 2025");
  });
});

describe("whereWord", () => {
  it("names every place a row ran", () => {
    expect(whereWord("on-device")).toBe("On-device");
    expect(whereWord("cloud")).toBe("Cloud");
    expect(whereWord("lookup")).toBe("Lookup");
    expect(whereWord("account")).toBe("Account");
  });
});

describe("ledgerCsv", () => {
  const row = (sent: string): LedgerRow => ({ id: "1", at: Date.UTC(2026, 10, 30, 15, 42), task: "Search related bills", where: "lookup", door: "public", sent });
  it("writes the exact header and ISO times", () => {
    const [header, first] = ledgerCsv([row("Nothing")]).replace("﻿", "").split("\r\n");
    expect(header).toBe("Time,Task,Ran where,What left this device");
    expect(first).toBe("2026-11-30T15:42:00.000Z,Search related bills,Lookup,Nothing");
  });
  it("quotes a sent text that holds a comma", () => {
    expect(ledgerCsv([row("Keywords: rent, tenant")])).toContain('"Keywords: rent, tenant"');
  });
});
