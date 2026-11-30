// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import type { LedgerRow } from "@sidebar/core";
import { DeviceNote } from "../src/shell/DeviceNote";

afterEach(cleanup);

const NOW = new Date(2026, 10, 30, 12); // Monday
const row = (at: Date, over: Partial<LedgerRow> = {}): LedgerRow => ({
  id: String(at.getTime()) + (over.group ?? ""),
  at: at.getTime(),
  task: "Read article in the cloud",
  where: "cloud",
  door: "private",
  sent: "Article text",
  ...over,
});
const ledgerOf = (rows: LedgerRow[]) => ({ list: async () => rows });
const ready = async () => "available" as const;

describe("DeviceNote", () => {
  it("says none when nothing was sent this week", async () => {
    render(<DeviceNote ledger={ledgerOf([])} modelStatus={ready} scope="extension" now={() => NOW} />);
    expect(await screen.findByText("On-device model ready. Article text sent this week: none.")).toBeTruthy();
  });
  it("counts one approval group this week and ignores last week", async () => {
    const rows = [
      row(new Date(2026, 10, 30, 9), { group: "a" }),
      row(new Date(2026, 10, 30, 9, 1), { group: "a" }),
      row(new Date(2026, 10, 27, 9), { group: "b" }),
    ];
    render(<DeviceNote ledger={ledgerOf(rows)} modelStatus={ready} scope="extension" now={() => NOW} />);
    expect(await screen.findByText("On-device model ready. Article text sent this week: once, with your approval.")).toBeTruthy();
  });
  it("counts several approvals", async () => {
    const rows = [row(new Date(2026, 10, 30, 9), { group: "a" }), row(new Date(2026, 10, 30, 10), { group: "b" })];
    render(<DeviceNote ledger={ledgerOf(rows)} modelStatus={ready} scope="extension" now={() => NOW} />);
    expect(await screen.findByText("On-device model ready. Article text sent this week: 2 times, with your approval.")).toBeTruthy();
  });
  it("is green when the model is ready and grey otherwise", async () => {
    const first = render(<DeviceNote ledger={ledgerOf([])} modelStatus={ready} scope="extension" now={() => NOW} />);
    const green = await screen.findByText(/On-device model ready/);
    expect(green.className).toContain("bg-[#E3F4EE]");
    first.unmount();
    render(<DeviceNote ledger={ledgerOf([])} modelStatus={async () => "downloading"} scope="extension" now={() => NOW} />);
    const grey = await screen.findByText("On-device model downloading. Article text sent this week: none.");
    expect(grey.className).toContain("bg-[#F0F2F5]");
  });
  it("names the website in the website scope", async () => {
    render(<DeviceNote ledger={ledgerOf([])} modelStatus={ready} scope="website" now={() => NOW} />);
    expect(await screen.findByText("On-device model ready. Article text sent from this website this week: none.")).toBeTruthy();
  });
  it("shows a checking line first", () => {
    render(<DeviceNote ledger={ledgerOf([])} modelStatus={() => new Promise(() => undefined)} scope="extension" now={() => NOW} />);
    expect(screen.getByText("Checking the on-device model.")).toBeTruthy();
  });
  it("leaves the second sentence out when the ledger cannot be read", async () => {
    render(<DeviceNote ledger={{ list: async () => Promise.reject(new Error("corrupt")) }} modelStatus={ready} scope="extension" now={() => NOW} />);
    expect(await screen.findByText("On-device model ready.")).toBeTruthy();
  });
});
