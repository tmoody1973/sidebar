// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { PersonalContext } from "../src/settings/PersonalContext";
import { memorySettings, type SettingsStore } from "../src/settings/store";

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

const box = () => screen.getByRole("textbox") as HTMLTextAreaElement;
const type = (text: string) => fireEvent.change(box(), { target: { value: text } });

describe("PersonalContext", () => {
  it("shows the design's heading, chip, label and a three-row textarea with the 500 limit", async () => {
    render(<PersonalContext settings={memorySettings()} />);
    expect(screen.getByRole("heading", { name: "Personal context" })).toBeTruthy();
    expect(screen.getByText("Never leaves this device")).toBeTruthy();
    expect(screen.getByText("Describe yourself in a sentence or two. Sidebar uses it to explain what a bill means for you.")).toBeTruthy();
    await waitFor(() => expect(box().disabled).toBe(false));
    expect(box().rows).toBe(3);
    expect(box().maxLength).toBe(500);
    expect(screen.getByText("Up to 500 characters.")).toBeTruthy();
    expect(screen.getByText("Sidebar does not use this yet. When it does, it stays on this device.")).toBeTruthy();
    expect(box().placeholder).toBe("e.g. I rent, have employer insurance, two kids in public school");
  });

  it("shows what is stored", async () => {
    render(<PersonalContext settings={memorySettings({ personalContext: "I rent in Milwaukee." })} />);
    await waitFor(() => expect(box().value).toBe("I rent in Milwaukee."));
  });

  it("saves on blur and says so", async () => {
    const settings = memorySettings();
    render(<PersonalContext settings={settings} />);
    await waitFor(() => expect(box().disabled).toBe(false));
    type("Two kids in public school");
    fireEvent.blur(box());
    await waitFor(async () => expect(await settings.get("personalContext")).toBe("Two kids in public school"));
    expect((await screen.findByRole("status")).textContent).toBe("Saved on this device.");
  });

  describe("debounce", () => {
    beforeEach(() => vi.useFakeTimers({ shouldAdvanceTime: true }));
    it("saves once, 800 ms after typing stops", async () => {
      const base = memorySettings();
      const set = vi.fn(base.set);
      render(<PersonalContext settings={{ ...base, set } as SettingsStore} />);
      await waitFor(() => expect(box().disabled).toBe(false));
      type("I");
      type("I rent");
      await act(async () => void vi.advanceTimersByTime(799));
      expect(set).not.toHaveBeenCalled();
      await act(async () => void vi.advanceTimersByTime(2));
      await waitFor(() => expect(set).toHaveBeenCalledTimes(1));
      expect(set).toHaveBeenCalledWith("personalContext", "I rent");
    });
    it("typing then leaving within 800 ms still saves (blur), and only once", async () => {
      const base = memorySettings();
      const set = vi.fn(base.set);
      render(<PersonalContext settings={{ ...base, set } as SettingsStore} />);
      await waitFor(() => expect(box().disabled).toBe(false));
      type("quick");
      fireEvent.blur(box());
      await act(async () => void vi.advanceTimersByTime(2000));
      expect(set).toHaveBeenCalledTimes(1);
    });
  });

  it("cuts a 5,000-character paste to 500 and says so", async () => {
    const settings = memorySettings();
    render(<PersonalContext settings={settings} />);
    await waitFor(() => expect(box().disabled).toBe(false));
    type("x".repeat(5000));
    expect(box().value).toHaveLength(500);
    expect(screen.getByText("Shortened to 500 characters.")).toBeTruthy();
    fireEvent.blur(box());
    await waitFor(async () => expect((await settings.get("personalContext")).length).toBe(500));
  });

  it("keeps newlines and emoji, and stores an emptied field as an empty string", async () => {
    const settings = memorySettings({ personalContext: "old" });
    render(<PersonalContext settings={settings} />);
    await waitFor(() => expect(box().value).toBe("old"));
    type("Line one\nLine two 🏠");
    fireEvent.blur(box());
    await waitFor(async () => expect(await settings.get("personalContext")).toBe("Line one\nLine two 🏠"));
    type("");
    fireEvent.blur(box());
    await waitFor(async () => expect(await settings.get("personalContext")).toBe(""));
  });

  it("a failed save keeps the typed text and says so", async () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    const base = memorySettings();
    render(<PersonalContext settings={{ ...base, set: () => Promise.reject(new Error("quota")) }} />);
    await waitFor(() => expect(box().disabled).toBe(false));
    type("keep me");
    fireEvent.blur(box());
    expect(await screen.findByText("Could not save this setting. Try again.")).toBeTruthy();
    expect(box().value).toBe("keep me");
  });

  it("an unreadable store shows the error and is never overwritten", async () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    const base = memorySettings();
    const set = vi.fn(base.set);
    render(<PersonalContext settings={{ ...base, get: () => Promise.reject(new Error("blocked")), set } as SettingsStore} />);
    expect(await screen.findByText("Could not read this setting.")).toBeTruthy();
    expect(box().disabled).toBe(true);
    fireEvent.blur(box());
    expect(set).not.toHaveBeenCalled();
  });

  it("never logs the text, even when a save fails", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const base = memorySettings();
    render(<PersonalContext settings={{ ...base, set: () => Promise.reject(new Error("quota")) }} />);
    await waitFor(() => expect(box().disabled).toBe(false));
    type("my private sentence");
    fireEvent.blur(box());
    await screen.findByText("Could not save this setting. Try again.");
    expect(JSON.stringify(log.mock.calls)).not.toContain("my private sentence");
  });
});
