// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { retentionCutoff } from "@sidebar/core";
import { PrivacyGroup } from "../src/settings/PrivacyGroup";
import { memorySettings, type SettingsStore } from "../src/settings/store";

afterEach(cleanup);

const ledger = () => ({ prune: vi.fn(async () => 0) }) as never;
const group = (name: string) => screen.getByRole("radiogroup", { name });
const pressed = (name: string) => [...group(name).querySelectorAll("[role=radio]")].filter((b) => b.getAttribute("aria-checked") === "true").map((b) => b.textContent);
const options = (name: string) => [...group(name).querySelectorAll("[role=radio]")].map((b) => b.textContent);

describe("PrivacyGroup", () => {
  it("shows the design's four rows, labels, help and option order, with the PRD defaults pressed", async () => {
    render(<PrivacyGroup settings={memorySettings()} scope="extension" ledger={ledger()} />);
    expect(screen.getByRole("heading", { name: "Privacy and AI" })).toBeTruthy();
    for (const [label, help] of [
      ["AI mode", "On-device only turns off every cloud feature."],
      ["Cloud consent", "When a bill is too long for the on-device model."],
      ["Reading trail", "The list of articles that led you to bills."],
      ["Keep privacy ledger for", "How long the log of requests is kept."],
    ]) {
      expect(screen.getByText(label!)).toBeTruthy();
      expect(screen.getByText(help!)).toBeTruthy();
    }
    expect(options("AI mode")).toEqual(["On-device only", "On-device first"]);
    expect(options("Cloud consent")).toEqual(["Ask every time", "Always allow", "Never"]);
    expect(options("Reading trail")).toEqual(["This device only", "Sync to account"]);
    expect(options("Keep privacy ledger for")).toEqual(["7 days", "30 days", "Until cleared"]);
    await waitFor(() => expect(pressed("AI mode")).toEqual(["On-device first"]));
    expect(pressed("Cloud consent")).toEqual(["Ask every time"]);
    expect(pressed("Reading trail")).toEqual(["This device only"]);
    expect(pressed("Keep privacy ledger for")).toEqual(["30 days"]);
  });

  it("choosing On-device only writes aiMode", async () => {
    const settings = memorySettings();
    render(<PrivacyGroup settings={settings} scope="extension" ledger={ledger()} />);
    fireEvent.click(within(group("AI mode")).getByRole("radio", { name: "On-device only" }));
    await waitFor(async () => expect(await settings.get("aiMode")).toBe("device-only"));
    await waitFor(() => expect(pressed("AI mode")).toEqual(["On-device only"]));
  });

  it("choosing 7 days writes ledgerDays and prunes with that cutoff; Until cleared never prunes", async () => {
    const settings = memorySettings();
    const l = ledger();
    render(<PrivacyGroup settings={settings} scope="extension" ledger={l} />);
    fireEvent.click(within(group("Keep privacy ledger for")).getByRole("radio", { name: "7 days" }));
    await waitFor(() => expect((l as unknown as { prune: ReturnType<typeof vi.fn> }).prune).toHaveBeenCalledTimes(1));
    const cutoff = (l as unknown as { prune: ReturnType<typeof vi.fn> }).prune.mock.calls[0]![0] as number;
    expect(Math.abs(cutoff - (retentionCutoff(7, new Date()) as number))).toBeLessThan(2000);
    expect(await settings.get("ledgerDays")).toBe(7);
    fireEvent.click(within(group("Keep privacy ledger for")).getByRole("radio", { name: "Until cleared" }));
    await waitFor(async () => expect(await settings.get("ledgerDays")).toBe("forever"));
    expect((l as unknown as { prune: ReturnType<typeof vi.fn> }).prune).toHaveBeenCalledTimes(1);
  });

  it("does not prune when the choice could not be saved", async () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    const base = memorySettings();
    const failing: SettingsStore = { ...base, set: () => Promise.reject(new Error("quota")) };
    const l = ledger();
    render(<PrivacyGroup settings={failing} scope="extension" ledger={l} />);
    fireEvent.click(within(group("Keep privacy ledger for")).getByRole("radio", { name: "7 days" }));
    expect(await screen.findByText("Could not save this setting. Try again.")).toBeTruthy();
    expect((l as unknown as { prune: ReturnType<typeof vi.fn> }).prune).not.toHaveBeenCalled();
  });

  it("Reading trail: Sync to account is off with its note (extension)", async () => {
    render(<PrivacyGroup settings={memorySettings()} scope="extension" ledger={ledger()} />);
    expect(screen.getByText("Syncing is not built yet.")).toBeTruthy();
    const sync = within(group("Reading trail")).getByRole("radio", { name: "Sync to account" });
    expect(sync.hasAttribute("disabled") || sync.getAttribute("aria-disabled") === "true").toBe(true);
  });

  it("Reading trail on the website: both options off, and it says the extension keeps it", async () => {
    render(<PrivacyGroup settings={memorySettings()} scope="website" ledger={ledger()} />);
    expect(screen.getByText("Kept by the Sidebar extension. This website does not read articles.")).toBeTruthy();
    for (const r of within(group("Reading trail")).getAllByRole("radio")) expect(r.hasAttribute("disabled") || r.getAttribute("aria-disabled") === "true").toBe(true);
  });

  it("an unreadable store presses nothing and says so on each row", async () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    const broken: SettingsStore = { ...memorySettings(), get: () => Promise.reject(new Error("blocked")) };
    render(<PrivacyGroup settings={broken} scope="extension" ledger={ledger()} />);
    await waitFor(() => expect(screen.getAllByText("Could not read this setting.").length).toBeGreaterThanOrEqual(3));
    expect(pressed("AI mode")).toEqual([]);
    expect(pressed("Cloud consent")).toEqual([]);
    expect(pressed("Keep privacy ledger for")).toEqual([]);
  });
});
