// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { OnDeviceUnavailableError, TooLongError } from "@sidebar/ai";
import { SummaryBlock } from "../src/bill/SummaryBlock";

afterEach(cleanup);
const URL = "https://www.congress.gov/bill/119th-congress/house-bill/1";

describe("SummaryBlock", () => {
  it("shows the on-device summary with its badge", async () => {
    const summarize = vi.fn(async () => ({ text: "Caps insulin costs.", where: "on-device" as const }));
    render(<SummaryBlock text="Official summary." officialUrl={URL} summarize={summarize} />);
    expect(await screen.findByText("Caps insulin costs.")).toBeTruthy();
    expect(screen.getByText("On-device")).toBeTruthy();
    expect(summarize).toHaveBeenCalledWith({ text: "Official summary.", length: "page" });
  });

  it("on success the footer reads 'Written from the official summary.' with the link on the last two words", async () => {
    const summarize = vi.fn(async () => ({ text: "Caps insulin costs.", where: "on-device" as const }));
    render(<SummaryBlock text="Official summary." officialUrl={URL} summarize={summarize} />);
    await screen.findByText("Caps insulin costs.");
    expect(screen.getByText(/Written from the/).textContent).toBe("Written from the official summary.");
    expect(screen.getByRole("link", { name: "official summary" }).getAttribute("href")).toBe(URL);
    expect(screen.queryByRole("link", { name: "Read the official summary" })).toBeNull();
  });

  it("explains a summary too long for the device, with the official link and no badge", async () => {
    const summarize = vi.fn(async () => Promise.reject(new TooLongError(167_166, 24_000)));
    render(<SummaryBlock text="x" officialUrl={URL} summarize={summarize} />);
    expect(await screen.findByText("This bill's official summary is too long to summarize on your device.")).toBeTruthy();
    expect(screen.getByRole("link", { name: "Read the official summary" }).getAttribute("href")).toBe(URL);
    expect(screen.queryByText("On-device")).toBeNull();
  });

  it("says when there is no official summary, without calling the model", () => {
    const summarize = vi.fn();
    render(<SummaryBlock text={null} officialUrl={URL} summarize={summarize} />);
    expect(screen.getByText("No official summary is available yet.")).toBeTruthy();
    expect(summarize).not.toHaveBeenCalled();
  });

  it("shows only the official link when the on-device model is not ready", async () => {
    const summarize = vi.fn(async () => Promise.reject(new OnDeviceUnavailableError("no-interface")));
    render(<SummaryBlock text="x" officialUrl={URL} summarize={summarize} />);
    expect(await screen.findByRole("link", { name: "Read the official summary" })).toBeTruthy();
    expect(screen.queryByText("On-device")).toBeNull();
    expect(screen.queryByText(/too long/)).toBeNull();
  });

  describe("cloud with consent (hybrid)", () => {
    const memoryConsent = (start: "ask" | "always" | "never") => {
      let v = start;
      return { get: vi.fn(async () => v), set: vi.fn(async (c: typeof v) => void (v = c)) };
    };
    const cloud = (over: Record<string, unknown> = {}) => ({
      reason: vi.fn(async () => "too-long" as const),
      hybrid: vi.fn(async () => ({ text: "Cuts taxes and changes Medicaid.", where: "cloud" as const })),
      consent: memoryConsent("ask"),
      aiMode: { get: vi.fn(async () => "device-first" as const), set: vi.fn() },
      ...over,
    });

    it("asks before sending anything, naming what would be sent", async () => {
      const c = cloud();
      render(<SummaryBlock text={"x".repeat(30)} officialUrl={URL} summarize={vi.fn()} label="H.R. 1" cloud={c} />);
      expect(await screen.findByText("Summarize in the cloud?")).toBeTruthy();
      expect(screen.getByText(/the public official summary of H\.R\. 1 — not the article you are reading —/)).toBeTruthy();
      expect(screen.getByText(/too long for your device/)).toBeTruthy();
      expect(c.hybrid).not.toHaveBeenCalled();
    });

    it("summarizes in the cloud after consent, shows the Cloud badge, and remembers when asked to", async () => {
      const c = cloud();
      render(<SummaryBlock text={"x".repeat(30)} officialUrl={URL} summarize={vi.fn()} label="H.R. 1" cloud={c} />);
      fireEvent.click(await screen.findByRole("checkbox", { name: "Remember my choice" }));
      fireEvent.click(screen.getByRole("button", { name: "Summarize in the cloud" }));
      expect(await screen.findByText("Cuts taxes and changes Medicaid.")).toBeTruthy();
      expect(screen.getByText("Cloud")).toBeTruthy();
      expect(c.hybrid).toHaveBeenCalledWith({ text: "x".repeat(30), length: "page", label: "H.R. 1" });
      expect(c.consent.set).toHaveBeenCalledWith("always");
    });

    it("keeps everything on the device when the reader says so, and remembers only if asked", async () => {
      const c = cloud();
      render(<SummaryBlock text={"x".repeat(30)} officialUrl={URL} summarize={vi.fn()} label="H.R. 1" cloud={c} />);
      fireEvent.click(await screen.findByRole("checkbox", { name: "Remember my choice" }));
      fireEvent.click(await screen.findByRole("button", { name: "Keep everything on this device" }));
      expect(c.consent.set).toHaveBeenCalledWith("never");
      expect(c.hybrid).not.toHaveBeenCalled();
      expect(await screen.findByText("This bill's official summary is too long to summarize on your device.")).toBeTruthy();
    });

    it("declining once without 'Remember my choice' saves nothing, so the next bill asks again", async () => {
      const c = cloud();
      render(<SummaryBlock text={"x".repeat(30)} officialUrl={URL} summarize={vi.fn()} label="H.R. 1" cloud={c} />);
      fireEvent.click(await screen.findByRole("button", { name: "Keep everything on this device" }));
      expect(c.consent.set).not.toHaveBeenCalled();
      expect(c.hybrid).not.toHaveBeenCalled();
    });

    it("does not spin forever when a setup step fails", async () => {
      const c = cloud({ reason: vi.fn(async () => Promise.reject(new Error("storage unavailable"))) });
      render(<SummaryBlock text="x" officialUrl={URL} summarize={vi.fn()} label="H.R. 1" cloud={c} />);
      await screen.findByRole("link", { name: "Read the official summary" });
      await new Promise((r) => setTimeout(r, 50));
      expect(screen.queryByText("Writing a plain-language summary…")).toBeNull();
    });

    it("tells the reader when the cloud summary fails, instead of going silent", async () => {
      const c = cloud({ consent: memoryConsent("always"), hybrid: vi.fn(async () => Promise.reject(new Error("429"))) });
      render(<SummaryBlock text="x" officialUrl={URL} summarize={vi.fn()} label="H.R. 1" cloud={c} />);
      expect(await screen.findByText("The cloud summary is not available right now. The official summary is linked below.")).toBeTruthy();
    });

    it("goes straight to the cloud when the reader chose always, and never asks", async () => {
      const c = cloud({ consent: memoryConsent("always"), reason: vi.fn(async () => "no-model" as const) });
      render(<SummaryBlock text="x" officialUrl={URL} summarize={vi.fn()} label="AB 840" cloud={c} />);
      expect(await screen.findByText("Cuts taxes and changes Medicaid.")).toBeTruthy();
      expect(screen.queryByText("Summarize in the cloud?")).toBeNull();
    });

    it("On-device only: no consent card and no cloud call, even with consent always", async () => {
      const c = cloud({ consent: memoryConsent("always"), aiMode: { get: vi.fn(async () => "device-only" as const), set: vi.fn() } });
      render(<SummaryBlock text="x" officialUrl={URL} summarize={vi.fn()} label="H.R. 1" cloud={c} />);
      // The settled device-only state first (the link renders even while loading), then the negatives.
      expect(await screen.findByText("This bill's official summary is too long to summarize on your device.")).toBeTruthy();
      expect(c.aiMode.get).toHaveBeenCalled();
      expect(screen.queryByText("Summarize in the cloud?")).toBeNull();
      expect(c.hybrid).not.toHaveBeenCalled();
    });

    it("uses the device path when it can, without asking", async () => {
      const summarize = vi.fn(async () => ({ text: "On device.", where: "on-device" as const }));
      const c = cloud({ reason: vi.fn(async () => null) });
      render(<SummaryBlock text="x" officialUrl={URL} summarize={summarize} label="S. 5" cloud={c} />);
      expect(await screen.findByText("On device.")).toBeTruthy();
      expect(c.hybrid).not.toHaveBeenCalled();
    });
  });
});

