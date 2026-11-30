// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { createLedger, memoryStore } from "@sidebar/core";
import { memorySettings, type SettingsStore } from "@sidebar/ui";
import { App } from "../src/App";
import type { Services } from "../src/services";

afterEach(cleanup);

function fake(over: Partial<Services> = {}): Services {
  return {
    ledger: createLedger(memoryStore()),
    ready: async () => ({ message: null }),
    watchUser: (cb) => {
      cb({ email: "reader@example.com", hasGoogle: true });
      return () => undefined;
    },
    signInWithGoogle: async () => ({ message: null, docketChanged: false }),
    loadEntries: async () => [],
    lookupBill: async () => Promise.reject(new Error("offline")),
    addBill: async () => undefined,
    removeBill: async () => undefined,
    markSeen: async () => undefined,
    loadWatches: async () => [],
    createWatch: async () => ({ watchId: "w", matches: 0, existing: false }),
    setPaused: async () => undefined,
    dismiss: async () => undefined,
    deleteWatch: async () => undefined,
    savedIds: async () => new Set<string>(),
    modelStatus: async () => "available",
    summarize: (async () => Promise.reject(new Error("unused"))) as unknown as Services["summarize"],
    cloud: {} as Services["cloud"],
    signOut: async () => ({ message: "Signed out.", docketChanged: false }),
    settings: memorySettings(),
    prepareModel: (async () => undefined) as Services["prepareModel"],
    exportData: async () => "{}",
    deleteEverything: async () => ({ kind: "done" }),
    ...over,
  };
}
const current = () => {
  const nav = screen.getByRole("navigation", { name: "Main" });
  return within(nav).getAllByRole("link").filter((l) => l.getAttribute("aria-current") === "page").map((l) => l.textContent);
};

describe("App", () => {
  it("shows the landing page at the root at once, with no navigation and no sign-in", () => {
    let signIns = 0;
    render(<App services={fake({ ready: async () => (signIns++, { message: null }) })} pathname="/" />);
    expect(screen.getByRole("heading", { level: 1, name: "The law behind the news, read privately." })).toBeTruthy();
    expect(screen.queryByRole("navigation", { name: "Main" })).toBeNull();
    expect(screen.getAllByRole("link", { name: "Open the app" })[0]!.getAttribute("href")).toBe("/docket");
    expect(signIns).toBe(0);
  });
  it("shows the docket with the device note and Docket current", async () => {
    render(<App services={fake()} pathname="/docket" />);
    expect(await screen.findByRole("heading", { name: "Your docket" })).toBeTruthy();
    expect(await screen.findByText(/On-device model ready\. Article text sent from this website this week: none\./)).toBeTruthy();
    expect(current()).toEqual(["Docket"]);
  });
  it("shows the ledger without the device note", async () => {
    render(<App services={fake()} pathname="/ledger" />);
    expect(await screen.findByRole("heading", { name: "Privacy ledger" })).toBeTruthy();
    expect(screen.queryByText(/Article text sent from this website/)).toBeNull();
    expect(screen.getByText(/This list covers this website only/)).toBeTruthy();
    expect(current()).toEqual(["Privacy ledger"]);
  });
  it("shows the Topic watches page, not a placeholder, with Topic watches current", async () => {
    render(<App services={fake()} pathname="/watches" />);
    expect(await screen.findByRole("heading", { name: "Topic watches", level: 1 })).toBeTruthy();
    expect(await screen.findByText("You have no topic watches yet")).toBeTruthy();
    expect(screen.getByRole("region", { name: "New watch" })).toBeTruthy();
    expect(screen.queryByText(/not built yet/)).toBeNull();
    expect(current()).toEqual(["Topic watches"]);
  });
  it("shows not-found", async () => {
    render(<App services={fake()} pathname="/nope" />);
    expect(await screen.findByRole("heading", { name: "Page not found" })).toBeTruthy();
    expect(current()).toEqual([]);
  });
  it("shows the settings page with Settings current and the website scope line", async () => {
    render(<App services={fake()} pathname="/settings" />);
    expect(await screen.findByRole("heading", { name: "Settings", level: 1 })).toBeTruthy();
    expect(screen.getByText(/These settings apply to this website on this computer/)).toBeTruthy();
    expect(current()).toEqual(["Settings"]);
  });
  it("shows the setup page with no navigation", async () => {
    render(<App services={fake()} pathname="/setup" />);
    expect(await screen.findByRole("heading", { level: 1, name: "The law behind the news, read privately." })).toBeTruthy();
    expect(screen.queryByRole("navigation", { name: "Main" })).toBeNull();
  });
  it("the setup page is the install page: the exact download URL, the four steps, and the README link", async () => {
    render(<App services={fake()} pathname="/setup" />);
    const download = await screen.findByRole("link", { name: "Download Sidebar for Chrome" });
    expect(download.getAttribute("href")).toBe("https://sidebar-law.web.app/download/sidebar-extension-0.1.0.zip");
    expect(screen.getByText("Unzip it.")).toBeTruthy();
    expect(screen.getByRole("link", { name: "Build it from the code" }).getAttribute("href")).toBe("https://github.com/tmoody1973/sidebar#setup-for-judges");
  });
  it("the landing page's install button goes to /setup", () => {
    render(<App services={fake()} pathname="/" />);
    const installs = screen.getAllByRole("link").filter((l) => /install/i.test(l.textContent ?? ""));
    expect(installs.length).toBeGreaterThan(0);
    expect(installs.some((l) => l.getAttribute("href") === "/setup")).toBe(true);
    expect(installs.some((l) => l.getAttribute("href") === "#try")).toBe(false);
  });
  it("the website shell links to the install page and the empty docket does too", async () => {
    render(<App services={fake()} pathname="/docket" />);
    await screen.findByText("Your docket is empty");
    const links = screen.getAllByRole("link", { name: "Get the extension" });
    expect(links.length).toBe(2); // the navigation, and the empty docket's card
    for (const l of links) expect(l.getAttribute("href")).toBe("/setup");
  });
  it("prunes the ledger once at start with the stored retention", async () => {
    const ledger = createLedger(memoryStore());
    const prune = vi.spyOn(ledger, "prune");
    render(<App services={fake({ ledger, settings: memorySettings({ ledgerDays: 7 }) })} pathname="/ledger" />);
    await vi.waitFor(() => expect(prune).toHaveBeenCalledTimes(1));
    expect(prune.mock.calls[0]![0]).toBeGreaterThan(Date.now() - 8 * 86_400_000);
  });
  it("never prunes when the retention is Until cleared or cannot be read", async () => {
    const ledger = createLedger(memoryStore());
    const prune = vi.spyOn(ledger, "prune");
    const first = render(<App services={fake({ ledger, settings: memorySettings({ ledgerDays: "forever" }) })} pathname="/ledger" />);
    await screen.findByRole("heading", { name: "Privacy ledger" });
    first.unmount();
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    const broken = { ...memorySettings(), get: () => Promise.reject(new Error("blocked")) } as SettingsStore;
    render(<App services={fake({ ledger, settings: broken })} pathname="/ledger" />);
    await screen.findByRole("heading", { name: "Privacy ledger" });
    expect(prune).not.toHaveBeenCalled();
  });
  it("marks Docket current on a bill page", async () => {
    render(<App services={fake()} pathname="/bill/us-119-hr-1" />);
    expect(await screen.findByRole("link", { name: "Back to docket" })).toBeTruthy();
    expect(current()).toEqual(["Docket"]);
  });
  it("shows the account line, or a sign-in button", async () => {
    const first = render(<App services={fake()} pathname="/ledger" />);
    expect(await screen.findByText("Signed in as reader@example.com")).toBeTruthy();
    first.unmount();
    const signedOut = fake({
      watchUser: (cb) => {
        cb({ email: null, hasGoogle: false });
        return () => undefined;
      },
    });
    render(<App services={signedOut} pathname="/ledger" />);
    expect(await screen.findByRole("button", { name: "Sign in with Google" })).toBeTruthy();
  });
  it("signed in with Google: shows a Sign out button; pressing it signs out, reloads the docket and says so", async () => {
    const signOut = vi.fn(async () => ({ message: "Signed out. Bills you saved with Google are still in that account; sign in again to see them.", docketChanged: true }));
    const loadEntries = vi.fn(async () => []);
    render(<App services={fake({ signOut, loadEntries })} pathname="/docket" />);
    const button = await screen.findByRole("button", { name: "Sign out" });
    expect(button.className).toContain("min-h-11");
    await vi.waitFor(() => expect(loadEntries).toHaveBeenCalledTimes(1));
    fireEvent.click(button);
    expect(await screen.findByText(/Signed out. Bills you saved with Google are still in that account/)).toBeTruthy();
    expect(signOut).toHaveBeenCalledTimes(1);
    await vi.waitFor(() => expect(loadEntries).toHaveBeenCalledTimes(2));
  });
  it("says so when signing out fails, and does not reload the docket", async () => {
    const signOut = async () => ({ message: "Could not sign out. Check your connection and try again.", docketChanged: false });
    const loadEntries = vi.fn(async () => []);
    render(<App services={fake({ signOut, loadEntries })} pathname="/docket" />);
    fireEvent.click(await screen.findByRole("button", { name: "Sign out" }));
    expect(await screen.findByText("Could not sign out. Check your connection and try again.")).toBeTruthy();
    expect(loadEntries).toHaveBeenCalledTimes(1);
  });
  it("an anonymous visitor sees Sign in with Google and no Sign out", async () => {
    const anon = fake({ watchUser: (cb) => (cb({ email: null, hasGoogle: false }), () => undefined) });
    render(<App services={anon} pathname="/ledger" />);
    await screen.findByRole("button", { name: "Sign in with Google" });
    expect(screen.queryByRole("button", { name: "Sign out" })).toBeNull();
  });
  it("shows the sign-in message from ready()", async () => {
    render(<App services={fake({ ready: async () => ({ message: "Signed in from the extension." }) })} pathname="/ledger" />);
    expect((await screen.findByRole("status")).textContent).toContain("Signed in from the extension.");
  });
  it("says so when sign-in fails", async () => {
    render(<App services={fake({ ready: async () => Promise.reject(new Error("offline")) })} pathname="/docket" />);
    expect((await screen.findByRole("status")).textContent).toContain("Could not sign in. Check your connection and reload.");
  });
  it("gives the bill page the website address of its own page to share", async () => {
    globalThis.ResizeObserver ??= class {
      observe(): void {}
      unobserve(): void {}
      disconnect(): void {}
    };
    const writeText = vi.fn(async () => undefined);
    Object.defineProperty(navigator, "clipboard", { value: { writeText }, configurable: true });
    const record = {
      billId: "us-119-hr-1", jurisdiction: "us", congressOrSession: 119, displayNumber: "H.R. 1", title: "A Act", shortTitle: null, otherTitles: [],
      sponsor: null, cosponsorCount: null, originChamber: "House", actions: [], latestAction: null, lawNumber: null, summaryText: null,
      officialUrl: "https://www.congress.gov/", sessionEnded: false, source: "congress.gov", fetchedAt: 0,
    } as unknown as Awaited<ReturnType<Services["lookupBill"]>>;
    render(<App services={fake({ lookupBill: async () => record })} pathname="/bill/us-119-hr-1" />);
    const share = await screen.findByRole("button", { name: "Share" });
    share.focus();
    for (const type of ["pointerDown", "mouseDown", "pointerUp", "mouseUp", "click"] as const) fireEvent[type](share, { button: 0, pointerType: "mouse", pointerId: 1 });
    const item = await screen.findByRole("menuitem", { name: "Copy link to this page" });
    for (const type of ["pointerDown", "mouseDown", "pointerUp", "mouseUp", "click"] as const) fireEvent[type](item, { button: 0, pointerType: "mouse", pointerId: 1 });
    await waitFor(() => expect(writeText).toHaveBeenCalledWith(`${location.origin}/bill/us-119-hr-1`));
  });
});
