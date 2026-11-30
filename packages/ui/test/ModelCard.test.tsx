// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { ModelStatus } from "@sidebar/ai";
import { ModelCard } from "../src/settings/ModelCard";
import { memorySettings } from "../src/settings/store";

afterEach(cleanup);

function setup(status: ModelStatus, opts: { aiMode?: "device-first" | "device-only"; prepare?: (cb: (f: number) => void) => Promise<void> } = {}) {
  const getStatus = vi.fn(async () => status);
  const prepare = vi.fn(opts.prepare ?? (async () => undefined));
  render(<ModelCard settings={memorySettings({ aiMode: opts.aiMode ?? "device-first" })} model={{ getStatus, prepare }} />);
  return { getStatus, prepare };
}
const bar = () => screen.getByRole("progressbar");

describe("ModelCard", () => {
  it("asks first: checking", () => {
    setup("available");
    expect(screen.getByRole("heading", { name: "On-device model" })).toBeTruthy();
    expect(screen.getByText("Checking this computer…")).toBeTruthy();
  });

  it("available: the design's line, a full green bar, and Check this device that asks again", async () => {
    const { getStatus } = setup("available");
    expect(await screen.findByText("Gemini Nano is downloaded and ready on this computer. It runs inside Chrome.")).toBeTruthy();
    expect(bar().getAttribute("aria-label")).toBe("Download complete");
    expect(bar().getAttribute("aria-valuenow")).toBe("100");
    fireEvent.click(screen.getByRole("button", { name: "Check this device" }));
    await waitFor(() => expect(getStatus).toHaveBeenCalledTimes(2));
  });

  it("downloadable: says what is needed and offers Get the on-device model, which calls prepare", async () => {
    const { prepare } = setup("downloadable");
    expect(await screen.findByText("Gemini Nano is not downloaded yet. It downloads once (about 4 GB) and needs about 22 GB of free disk space.")).toBeTruthy();
    expect(bar().getAttribute("aria-valuenow")).toBe("0");
    fireEvent.click(screen.getByRole("button", { name: "Get the on-device model" }));
    await waitFor(() => expect(prepare).toHaveBeenCalledTimes(1));
  });

  it("downloading with progress: the percent, in the line and on the bar", async () => {
    setup("downloadable", { prepare: (cb) => (cb(0.62), new Promise(() => undefined)) });
    fireEvent.click(await screen.findByRole("button", { name: "Get the on-device model" }));
    expect(await screen.findByText("Gemini Nano is downloading: 62%. You can keep browsing.")).toBeTruthy();
    expect(bar().getAttribute("aria-valuenow")).toBe("62");
  });

  it("downloading with no percent known (page reopened): an indeterminate bar", async () => {
    setup("downloading");
    expect(await screen.findByText("Gemini Nano is downloading. You can keep browsing.")).toBeTruthy();
    expect(bar().getAttribute("aria-valuenow")).toBeNull();
  });

  it("preparing: Getting the model ready", async () => {
    setup("downloadable", { prepare: (cb) => (cb(1), new Promise(() => undefined)) });
    fireEvent.click(await screen.findByRole("button", { name: "Get the on-device model" }));
    expect(await screen.findByText("Getting the model ready")).toBeTruthy();
    expect(screen.getByText("This takes a minute or two after the download.")).toBeTruthy();
  });

  it("unavailable: the requirements, a link, and the cloud line for device-first", async () => {
    setup("unavailable");
    expect(await screen.findByText("This computer cannot run the on-device model")).toBeTruthy();
    expect(screen.getByText("It needs 22 GB of free disk space, and a graphics card with more than 4 GB of memory or 16 GB of RAM and 4 CPU cores.")).toBeTruthy();
    expect(screen.getByRole("link", { name: "Learn what is needed" }).getAttribute("href")).toContain("developer.chrome.com");
    expect(screen.getByText("Sidebar can still read an article in the cloud. It asks you every time.")).toBeTruthy();
  });

  it("unavailable and On-device only: says the cloud is off instead", async () => {
    setup("unavailable", { aiMode: "device-only" });
    expect(await screen.findByText("Sidebar is set to On-device only, so it will not use the cloud.")).toBeTruthy();
    expect(screen.queryByText(/read an article in the cloud/)).toBeNull();
  });

  it("no-interface: needs Google Chrome", async () => {
    setup("no-interface");
    expect(await screen.findByText("Sidebar needs Google Chrome")).toBeTruthy();
    expect(screen.getByText("On-device needs Chrome 139 or later on a desktop or laptop.")).toBeTruthy();
  });

  it("failed: the plain sentence and Try again, which downloads again", async () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    let n = 0;
    const { prepare } = setup("downloadable", { prepare: () => (n++ === 0 ? Promise.reject(new Error("net")) : new Promise(() => undefined)) });
    fireEvent.click(await screen.findByRole("button", { name: "Get the on-device model" }));
    expect(await screen.findByText("The download did not finish. Check your connection and free disk space, then try again.")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    await waitFor(() => expect(prepare).toHaveBeenCalledTimes(2));
  });

  it("a status check that throws says so, with Try again", async () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    const getStatus = vi.fn().mockRejectedValueOnce(new Error("x")).mockResolvedValue("available");
    render(<ModelCard settings={memorySettings()} model={{ getStatus, prepare: vi.fn() }} />);
    expect(await screen.findByText("Could not check this computer.")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByText(/ready on this computer/)).toBeTruthy();
  });
});
