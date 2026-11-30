// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { SettingsPage, type SettingsPageProps } from "../src/settings/SettingsPage";
import { memorySettings, type SettingsStore } from "../src/settings/store";

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

const props = (settings: SettingsStore): SettingsPageProps => ({
  settings,
  scope: "website",
  model: { getStatus: async () => "available", prepare: async () => undefined },
  ledger: { prune: async () => 0 } as never,
  account: { user: null, signInWithGoogle: vi.fn(), signOut: null, openOnTheWeb: null, exportData: async () => "{}", deleteEverything: async () => ({ kind: "done" }), onDeleted: vi.fn() },
});

describe("SettingsPage states", () => {
  it("loading: one line, skeletons, and aria-busy, until the first read finishes", async () => {
    let release!: (v: "device-first") => void;
    const base = memorySettings();
    const slow: SettingsStore = { ...base, get: (key) => (key === "aiMode" ? new Promise((r) => (release = r as never)) : base.get(key)) as never };
    const { container } = render(<SettingsPage {...props(slow)} />);
    expect(screen.getByText("Reading your settings on this device…")).toBeTruthy();
    expect(container.querySelector("[aria-busy=true]")).toBeTruthy();
    expect(container.querySelectorAll("[data-skeleton]").length).toBeGreaterThanOrEqual(4);
    expect(screen.queryByRole("heading", { name: "Privacy and AI" })).toBeNull();
    release("device-first");
    expect(await screen.findByRole("heading", { name: "Privacy and AI" })).toBeTruthy();
    expect(screen.queryByText("Reading your settings on this device…")).toBeNull();
    expect(container.querySelector("[aria-busy=true]")).toBeNull();
  });

  it("keeps the heading in every state", async () => {
    render(<SettingsPage {...props(memorySettings())} />);
    expect(screen.getByRole("heading", { level: 1, name: "Settings" })).toBeTruthy();
  });

  it("error: an unusable store shows one alert with Retry, and nothing is changed", async () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    const set = vi.fn();
    const broken: SettingsStore = { ...memorySettings(), get: () => Promise.reject(new Error("blocked")), set };
    render(<SettingsPage {...props(broken)} />);
    expect(await screen.findByText("Could not read your settings on this device. Nothing was changed.")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Retry" })).toBeTruthy();
    expect(screen.queryByRole("heading", { name: "Privacy and AI" })).toBeNull();
    expect(set).not.toHaveBeenCalled();
  });

  it("Retry reads again and shows the page once the store works", async () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    const base = memorySettings();
    let broken = true;
    const flaky: SettingsStore = { ...base, get: (key) => (broken ? Promise.reject(new Error("blocked")) : base.get(key)) as never };
    render(<SettingsPage {...props(flaky)} />);
    fireEvent.click(await screen.findByRole("button", { name: "Retry" }));
    // Still broken: it says so again.
    expect(await screen.findByText("Could not read your settings on this device. Nothing was changed.")).toBeTruthy();
    broken = false;
    fireEvent.click(screen.getByRole("button", { name: "Retry" }));
    expect(await screen.findByRole("heading", { name: "Privacy and AI" })).toBeTruthy();
    expect(screen.queryByText("Could not read your settings on this device. Nothing was changed.")).toBeNull();
  });
});
