// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { citation, contextParagraph, createLedger, memoryStore, stageFromRecord } from "@sidebar/core";
import { ShareMenu } from "../src/bill/ShareMenu";
import { ab50, hr1234, press, stubResizeObserver } from "./billFixtures";

stubResizeObserver();

const LINK = "https://sidebar-law.web.app/bill/us-119-hr-1234";
const record = hr1234();
const stage = stageFromRecord(record);

let writeText: ReturnType<typeof vi.fn>;
let fetchSpy: ReturnType<typeof vi.fn>;

beforeEach(() => {
  writeText = vi.fn(async () => undefined);
  Object.defineProperty(navigator, "clipboard", { value: { writeText }, configurable: true });
  fetchSpy = vi.fn();
  vi.stubGlobal("fetch", fetchSpy);
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const open = async () => {
  render(<ShareMenu record={record} stage={stage} shareHref={LINK} />);
  const trigger = screen.getByRole("button", { name: "Share" });
  trigger.focus();
  press(trigger);
  await screen.findByRole("menu");
  return trigger;
};

describe("ShareMenu", () => {
  it("opens with the keyboard and lists five items in order, citations under their own heading", async () => {
    render(<ShareMenu record={record} stage={stage} shareHref={LINK} />);
    const trigger = screen.getByRole("button", { name: "Share" });
    expect(trigger.getAttribute("aria-haspopup")).toBe("true");
    trigger.focus();
    fireEvent.keyDown(trigger, { key: "Enter" });
    fireEvent.keyUp(trigger, { key: "Enter" });
    const menu = await screen.findByRole("menu");
    const items = screen.getAllByRole("menuitem").map((i) => i.textContent);
    expect(menu.getAttribute("aria-label")).toBe("Share this bill");
    expect(items).toEqual(["Copy link to this page", "Copy context paragraph", "APA style", "MLA style", "Chicago style"]);
    expect(menu.textContent).toContain("Copy citation");
  });

  it("Escape closes the menu and returns focus to Share", async () => {
    const trigger = await open();
    fireEvent.keyDown(screen.getByRole("menu"), { key: "Escape" });
    await waitFor(() => expect(screen.queryByRole("menu")).toBeNull());
    await waitFor(() => expect(document.activeElement).toBe(trigger));
  });

  it("copies the bare link and says what it holds", async () => {
    await open();
    press(screen.getByRole("menuitem", { name: "Copy link to this page" }));
    await waitFor(() => expect(writeText).toHaveBeenCalledWith(LINK));
    expect(LINK).toMatch(/^https?:\/\/[^?#]+\/bill\/[a-z0-9-]+$/);
    expect((await screen.findByRole("status")).textContent).toBe("Link copied. It holds only the bill number.");
  });

  it("copies the context paragraph, built from official facts", async () => {
    await open();
    press(screen.getByRole("menuitem", { name: "Copy context paragraph" }));
    await waitFor(() => expect(writeText).toHaveBeenCalledWith(contextParagraph(record, stage)));
    expect((await screen.findByRole("status")).textContent).toBe("Copied. It has only facts from the official record.");
  });

  it.each([
    ["APA style", "apa"],
    ["MLA style", "mla"],
    ["Chicago style", "chicago"],
  ] as const)("copies a %s citation", async (label, style) => {
    await open();
    press(screen.getByRole("menuitem", { name: label }));
    await waitFor(() => expect(writeText).toHaveBeenCalledWith(citation(record, style)));
    expect((await screen.findByRole("status")).textContent).toBe("Citation copied. Check it against your style guide.");
  });

  it("shows the failure line when the clipboard refuses", async () => {
    writeText.mockRejectedValueOnce(new Error("denied"));
    const error = vi.spyOn(console, "error").mockImplementation(() => undefined);
    await open();
    press(screen.getByRole("menuitem", { name: "Copy link to this page" }));
    expect((await screen.findByRole("status")).textContent).toBe("Could not copy. Try again.");
    error.mockRestore();
  });

  it("shows the failure line when there is no Clipboard API", async () => {
    Object.defineProperty(navigator, "clipboard", { value: undefined, configurable: true });
    await open();
    press(screen.getByRole("menuitem", { name: "Copy link to this page" }));
    expect((await screen.findByRole("status")).textContent).toBe("Could not copy. Try again.");
  });

  it("makes no network request and writes no ledger row", async () => {
    // ShareMenu is given no ledger; this pins that a ledger sitting beside it is never touched.
    const store = memoryStore();
    const write = vi.spyOn(store, "write");
    const ledger = createLedger(store);
    const append = vi.spyOn(ledger, "append");
    await open();
    press(screen.getByRole("menuitem", { name: "APA style" }));
    await waitFor(() => expect(writeText).toHaveBeenCalled());
    expect(fetchSpy).not.toHaveBeenCalled();
    expect(append).not.toHaveBeenCalled();
    expect(write).not.toHaveBeenCalled();
    expect(await ledger.list()).toEqual([]);
  });

  it("a Wisconsin bill offers only the MLA citation", async () => {
    render(<ShareMenu record={ab50()} stage={stageFromRecord(ab50())} shareHref={LINK} />);
    const trigger = screen.getByRole("button", { name: "Share" });
    trigger.focus();
    press(trigger);
    await screen.findByRole("menu");
    expect(screen.getAllByRole("menuitem").map((i) => i.textContent)).toEqual(["Copy link to this page", "Copy context paragraph", "MLA style"]);
  });
});
