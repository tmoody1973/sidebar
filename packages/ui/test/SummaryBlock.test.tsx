// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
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
});
