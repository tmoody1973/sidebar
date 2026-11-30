// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { ModelStatus } from "@sidebar/ai";
import { OnboardingPage, type OnboardingPageProps } from "../src/onboarding/OnboardingPage";
import { memorySettings } from "../src/settings/store";

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

const DOWNLOAD_URL = "https://sidebar-law.web.app/download/sidebar-extension-0.1.0.zip";
const SOURCE_URL = "https://github.com/tmoody1973/sidebar#setup-for-judges";

function page(status: ModelStatus = "downloadable", over: Partial<OnboardingPageProps> = {}) {
  const props: OnboardingPageProps = {
    settings: memorySettings(),
    scope: "website",
    model: { getStatus: async () => status, prepare: async () => undefined },
    docketHref: "/docket",
    installUrl: null,
    install: { downloadUrl: DOWNLOAD_URL, sourceUrl: SOURCE_URL },
    ...over,
  };
  render(<OnboardingPage {...props} />);
  return props;
}
const step = (title: string) => screen.getByRole("heading", { name: title }).closest("section")!;

describe("OnboardingPage: the design's frame", () => {
  it("has the wordmark, Skip setup, the headline, the intro, and the footer", async () => {
    page();
    expect(screen.getByRole("heading", { level: 1, name: "The law behind the news, read privately." })).toBeTruthy();
    expect(screen.getByText("Sidebar finds the legislation behind any story, on your own computer. Three things to know, then four quick steps.")).toBeTruthy();
    expect(screen.getByRole("link", { name: "Skip setup" }).getAttribute("href")).toBe("/docket");
    expect(screen.getByText("No account needed. You can sign in later to sync across devices.")).toBeTruthy();
    const go = screen.getByRole("link", { name: "Go to my docket" });
    expect(go.getAttribute("href")).toBe("/docket");
    expect(go.className).toContain("h-12");
  });

  it("has the three cards, the third with the corrected wording about what is sent", () => {
    page();
    expect(screen.getByText("It reads on your device")).toBeTruthy();
    expect(screen.getByText("An AI model inside Chrome reads the article. It stays on your computer unless you approve sending it.")).toBeTruthy();
    expect(screen.getByText("It looks up public records")).toBeTruthy();
    expect(screen.getByText("Only a bill number or a few topic words are sent, to official legislative sources.")).toBeTruthy();
    expect(screen.getByText("It asks before using the cloud")).toBeTruthy();
    expect(screen.getByText("Very long bills, and computers without the on-device model, need a bigger model. Sidebar asks first and shows exactly what will be sent, unless you chose Always allow for public bill summaries.")).toBeTruthy();
  });

  it("has the four steps in the design's order", () => {
    page();
    const titles = screen.getAllByRole("heading", { level: 2 }).map((h) => h.textContent);
    for (const t of ["Check this computer", "Download the on-device model", "Add the Chrome extension", "After your first bill: tell Sidebar about you (optional)"]) expect(titles).toContain(t);
    expect(titles.indexOf("Check this computer")).toBeLessThan(titles.indexOf("Download the on-device model"));
  });
});

describe("OnboardingPage: the install steps (website)", () => {
  it("shows the download button with the exact URL, then the four steps in order, then the requirements", () => {
    page();
    const block = screen.getByRole("region", { name: "Install Sidebar in Chrome" });
    const download = within(block).getByRole("link", { name: "Download Sidebar for Chrome" });
    expect(download.getAttribute("href")).toBe(DOWNLOAD_URL);
    const items = within(block).getAllByRole("listitem").map((li) => li.textContent);
    expect(items).toEqual([
      "Download Sidebar for Chrome",
      "Unzip it.",
      "In Chrome, open chrome://extensions, turn on Developer mode, click Load unpacked and choose the unzipped folder.",
      "Pin Sidebar from the puzzle-piece menu, open a news story that names a bill, and click the Sidebar icon.",
    ]);
    expect(within(block).getByText("Needs Google Chrome 139 or later on a desktop or laptop. The on-device model is a one-time download of about 4 GB and needs about 22 GB of free disk space.")).toBeTruthy();
    expect(within(block).getByRole("link", { name: "Build it from the code" }).getAttribute("href")).toBe(SOURCE_URL);
  });

  it("comes before the three cards", () => {
    page();
    const block = screen.getByRole("region", { name: "Install Sidebar in Chrome" });
    const card = screen.getByText("It reads on your device");
    expect(block.compareDocumentPosition(card) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it("is not shown in the extension, which is already installed", () => {
    page("available", { scope: "extension", install: null });
    expect(screen.queryByRole("region", { name: "Install Sidebar in Chrome" })).toBeNull();
    expect(screen.queryByRole("link", { name: "Download Sidebar for Chrome" })).toBeNull();
  });
});

describe("OnboardingPage: one primary action", () => {
  const blue = (el: HTMLElement) => el.className.includes("bg-[#1F4FD8]");
  const black = (el: HTMLElement) => el.className.includes("bg-[#101828]");

  it("website with the install block: Download is the only blue button; the model button and Go to my docket are secondary", async () => {
    page("downloadable");
    expect(blue(screen.getByRole("link", { name: "Download Sidebar for Chrome" }))).toBe(true);
    expect(blue(await screen.findByRole("button", { name: "Get the on-device model" }))).toBe(false);
    expect(black(screen.getByRole("link", { name: "Go to my docket" }))).toBe(false);
    const blueOnes = [...document.querySelectorAll("a, button")].filter((e) => blue(e as HTMLElement)).map((e) => e.textContent);
    expect(blueOnes).toEqual(["Download Sidebar for Chrome"]);
  });

  it("a store listing does not add a second primary while the install block shows", () => {
    page("downloadable", { installUrl: "https://chromewebstore.google.com/detail/x" });
    expect(blue(screen.getByRole("link", { name: "Add to Chrome" }))).toBe(false);
  });

  it("the extension has no install block, so the design's own emphasis stays", async () => {
    page("downloadable", { scope: "extension", install: null });
    expect(blue(await screen.findByRole("button", { name: "Get the on-device model" }))).toBe(true);
    expect(black(screen.getByRole("link", { name: "Go to my docket" }))).toBe(true);
  });
});

describe("OnboardingPage: step 1 and the model steps", () => {
  it("a computer that can run the model: step 1 Done; step 2 offers the download and the cloud", async () => {
    page("downloadable");
    expect(await within(step("Check this computer")).findByText("Done")).toBeTruthy();
    const two = step("Download the on-device model");
    expect(within(two).getByText("A one-time download of about 4 GB that takes several minutes. You can keep browsing.")).toBeTruthy();
    expect(within(two).getByRole("button", { name: "Get the on-device model" })).toBeTruthy();
    expect(within(two).getByRole("button", { name: "Use cloud only instead" })).toBeTruthy();
  });

  it("downloading: the bar says the percent, the line says it too, and nothing is Done until Chrome says so", async () => {
    let report!: (f: number) => void;
    page("downloadable", { model: { getStatus: async () => "downloadable", prepare: (cb) => ((report = cb), new Promise(() => undefined)) } });
    fireEvent.click(await screen.findByRole("button", { name: "Get the on-device model" }));
    await act0(() => report(0.62));
    const two = step("Download the on-device model");
    expect(within(two).getByRole("progressbar").getAttribute("aria-label")).toBe("Download 62 percent complete");
    expect(within(two).getByText("Downloading: 62%")).toBeTruthy();
    expect(within(two).queryByText("Done")).toBeNull();
    expect(two.className).toContain("border-[#1F4FD8]");
  });

  it("available: step 2 is Done with the ready line", async () => {
    page("available");
    expect(await screen.findByText("Ready. It runs inside Chrome.")).toBeTruthy();
    expect(within(step("Download the on-device model")).getByText("Done")).toBeTruthy();
    expect(within(step("Download the on-device model")).queryByRole("button", { name: "Use cloud only instead" })).toBeNull();
  });

  it("unsupported: step 1 says Not supported with the model card's copy, and step 2 says what the cloud means", async () => {
    page("unavailable");
    expect(await within(step("Check this computer")).findByText("Not supported")).toBeTruthy();
    expect(screen.getByText(/^This computer cannot run the on-device model\. It needs 22 GB/)).toBeTruthy();
    expect(screen.getByText("This computer cannot run the on-device model. Sidebar can read an article in the cloud instead, and asks you every time.")).toBeTruthy();
  });

  it("no-interface says Sidebar needs Google Chrome", async () => {
    page("no-interface");
    expect(await screen.findByText(/^Sidebar needs Google Chrome\./)).toBeTruthy();
  });

  it("On-device only: no cloud button, and the cloud line says it is off", async () => {
    page("unavailable", { settings: memorySettings({ aiMode: "device-only" }) });
    expect(await screen.findByText("Sidebar is set to On-device only, so it will not use the cloud.")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Use cloud only instead" })).toBeNull();
  });

  it("a failed download says so, and Try again downloads again", async () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    let n = 0;
    const prepare = vi.fn(() => (n++ === 0 ? Promise.reject(new Error("net")) : new Promise<void>(() => undefined)));
    page("downloadable", { model: { getStatus: async () => "downloadable", prepare } });
    fireEvent.click(await screen.findByRole("button", { name: "Get the on-device model" }));
    expect(await screen.findByText("The download did not finish. Check your connection and free disk space, then try again.")).toBeTruthy();
    fireEvent.click(within(step("Download the on-device model")).getByRole("button", { name: "Try again" }));
    await waitFor(() => expect(prepare).toHaveBeenCalledTimes(2));
  });

  it("a status check that throws says so on step 1, with Try again", async () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    const getStatus = vi.fn().mockRejectedValueOnce(new Error("x")).mockResolvedValue("available");
    page("available", { model: { getStatus, prepare: async () => undefined } });
    expect(await screen.findByText("Could not check this computer.")).toBeTruthy();
    fireEvent.click(within(step("Check this computer")).getByRole("button", { name: "Try again" }));
    expect(await within(step("Check this computer")).findByText("Done")).toBeTruthy();
  });

  it("Use cloud only instead: Skipped, and the line says it will ask before each article; nothing is stored", async () => {
    const settings = memorySettings();
    const set = vi.spyOn(settings, "set");
    page("downloadable", { settings });
    fireEvent.click(await screen.findByRole("button", { name: "Use cloud only instead" }));
    expect(within(step("Download the on-device model")).getByText("Skipped")).toBeTruthy();
    expect(screen.getByText("Sidebar will ask you before each article is read in the cloud.")).toBeTruthy();
    expect(set).not.toHaveBeenCalled();
  });
});

describe("OnboardingPage: step 3", () => {
  it("website, no store listing yet: How to add the extension, pointing at the install steps", async () => {
    page("downloadable");
    const link = within(step("Add the Chrome extension")).getByRole("link", { name: "How to add the extension" });
    expect(link.getAttribute("href")).toBe("#install");
  });
  it("website, with a listing: Add to Chrome", () => {
    page("downloadable", { installUrl: "https://chromewebstore.google.com/detail/x" });
    expect(within(step("Add the Chrome extension")).getByRole("link", { name: "Add to Chrome" }).getAttribute("href")).toBe("https://chromewebstore.google.com/detail/x");
  });
  it("extension: Done, it is added", () => {
    page("available", { scope: "extension", install: null });
    expect(within(step("Add the Chrome extension")).getByText("Sidebar is added to Chrome.")).toBeTruthy();
  });
});

describe("OnboardingPage: step 4 writes this device's settings", () => {
  it("has the chip, the three views (two not built yet), State, and the sentence field", () => {
    page();
    const four = step("After your first bill: tell Sidebar about you (optional)");
    expect(within(four).getByText("Never leaves this device")).toBeTruthy();
    const group = within(four).getByRole("radiogroup", { name: "How you will use Sidebar" });
    expect(within(group).getAllByRole("radio").map((r) => r.textContent)).toEqual(["Citizen", "Journalist", "Student"]);
    expect(within(four).getByText("State")).toBeTruthy();
    expect(within(four).getByLabelText("A sentence about you, so bills can be explained in your terms")).toBeTruthy();
    expect((within(four).getByLabelText(/A sentence about you/) as HTMLInputElement).placeholder).toBe("e.g. I rent, have employer insurance, two kids in public school");
  });

  it("saves the sentence on blur and records Wisconsin", async () => {
    const settings = memorySettings();
    page("downloadable", { settings });
    const input = (await screen.findByLabelText(/A sentence about you/)) as HTMLInputElement;
    await waitFor(() => expect(input.disabled).toBe(false));
    fireEvent.change(input, { target: { value: "I rent." } });
    fireEvent.blur(input);
    await waitFor(async () => expect(await settings.get("personalContext")).toBe("I rent."));
    await waitFor(async () => expect((await settings.get("location"))?.state).toBe("WI"));
  });

  it("saves Citizen as the view", async () => {
    const settings = memorySettings();
    page("downloadable", { settings });
    const group = screen.getByRole("radiogroup", { name: "How you will use Sidebar" });
    fireEvent.click(within(group).getByRole("radio", { name: "Citizen" }));
    await waitFor(async () => expect(await settings.get("view")).toBe("citizen"));
  });

  it("a failed save says so and keeps what was typed", async () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    const base = memorySettings();
    page("downloadable", { settings: { ...base, set: () => Promise.reject(new Error("quota")) } });
    const input = (await screen.findByLabelText(/A sentence about you/)) as HTMLInputElement;
    await waitFor(() => expect(input.disabled).toBe(false));
    fireEvent.change(input, { target: { value: "keep me" } });
    fireEvent.blur(input);
    expect(await screen.findByText("Could not save this setting. Try again.")).toBeTruthy();
    expect(input.value).toBe("keep me");
  });
});

async function act0(fn: () => void) {
  const { act } = await import("@testing-library/react");
  await act(async () => fn());
}
