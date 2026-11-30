// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { BillRecord } from "@sidebar/core";
import { BillPage } from "../src/bill/BillPage";
import { hr1234, press, stubResizeObserver } from "./billFixtures";

stubResizeObserver();

afterEach(cleanup);

const setup = (lookup: () => Promise<BillRecord> = async () => hr1234()) => {
  const lookupBill = vi.fn(lookup);
  const summarize = vi.fn(async () => ({ text: "Caps insulin costs.", where: "on-device" as const }));
  render(<BillPage billId="us-119-hr-1234" lookupBill={lookupBill} summarize={summarize} docketHref="/docket" shareOrigin="https://sidebar-law.web.app" />);
  return { lookupBill, summarize };
};

describe("BillPage success", () => {
  it("shows the header as designed, with no stage in the place line", async () => {
    setup();
    expect(await screen.findByRole("heading", { level: 1, name: "H.R. 1234 · Insulin Price Cap Act" })).toBeTruthy();
    expect(screen.getByText("U.S. House · 119th Congress")).toBeTruthy();
    expect(screen.getByText("Sponsor: Rep. Dana Whitfield · 42 cosponsors · House Committee on Energy and Commerce")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Share" })).toBeTruthy();
    const official = screen.getAllByRole("link", { name: "Official record" })[0]!; // the header's link comes first; the timeline repeats it
    expect(official.getAttribute("target")).toBe("_blank");
  });

  it("has a tab list named Bill sections with four tabs in order, Overview selected", async () => {
    setup();
    const list = await screen.findByRole("tablist", { name: "Bill sections" });
    const tabs = within(list).getAllByRole("tab");
    expect(tabs.map((t) => t.textContent)).toEqual(["Overview", "Second opinion", "Lobbying", "History"]);
    expect(tabs[0]!.getAttribute("aria-selected")).toBe("true");
  });

  it("opens the History panel when its tab is pressed", async () => {
    setup();
    press(await screen.findByRole("tab", { name: "History" }));
    expect(await screen.findByRole("heading", { name: "Action history" })).toBeTruthy();
  });

  it("does not summarize again when the reader leaves Overview and returns", async () => {
    const { summarize } = setup();
    await screen.findByText("Caps insulin costs.");
    press(screen.getByRole("tab", { name: "History" }));
    await screen.findByRole("heading", { name: "Action history" });
    press(screen.getByRole("tab", { name: "Overview" }));
    expect(summarize).toHaveBeenCalledTimes(1);
  });

  it("builds the share link from the record's bill ID, not the address the reader typed", async () => {
    const writeText = vi.fn(async () => undefined);
    Object.defineProperty(navigator, "clipboard", { value: { writeText }, configurable: true });
    const lookupBill = vi.fn(async () => hr1234());
    render(<BillPage billId="US-119-HR-1234?utm=x" lookupBill={lookupBill} summarize={vi.fn(async () => ({ text: "s", where: "on-device" as const }))} docketHref="/docket" shareOrigin="https://sidebar-law.web.app" />);
    const share = await screen.findByRole("button", { name: "Share" });
    share.focus();
    press(share);
    press(await screen.findByRole("menuitem", { name: "Copy link to this page" }));
    await vi.waitFor(() => expect(writeText).toHaveBeenCalledWith("https://sidebar-law.web.app/bill/us-119-hr-1234"));
  });

  it("moves between tabs with the arrow keys", async () => {
    setup();
    const first = await screen.findByRole("tab", { name: "Overview" });
    first.focus();
    fireEvent.keyDown(first, { key: "ArrowRight" });
    expect(screen.getByRole("tab", { name: "Second opinion" }).getAttribute("aria-selected")).toBe("true");
  });
});

describe("BillPage other states", () => {
  it("shows a loading line and busy marker while fetching", () => {
    render(<BillPage billId="x" lookupBill={() => new Promise(() => undefined)} summarize={vi.fn()} docketHref="/docket" shareOrigin="https://e.test" />);
    expect(screen.getByText("Fetching the official record…")).toBeTruthy();
    expect(document.querySelector("[aria-busy='true']")).not.toBeNull();
  });

  it("says plainly when no official record matches, with a way back", async () => {
    setup(() => Promise.reject(Object.assign(new Error("nf"), { code: "functions/not-found" })));
    expect(await screen.findByRole("heading", { name: "No official record matches this bill" })).toBeTruthy();
    expect(screen.getByText("Check the bill number. Nothing about what you were reading was sent.")).toBeTruthy();
    expect(screen.getAllByRole("link", { name: "Back to docket" }).length).toBeGreaterThan(0);
    expect(screen.queryByRole("tablist")).toBeNull();
  });

  it("shows the error copy and retries the lookup", async () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const { lookupBill } = setup(() => Promise.reject(new Error("offline")));
    expect(await screen.findByText("Could not reach the official record")).toBeTruthy();
    expect(screen.getByText("Nothing about what you were reading was sent. Check your connection and try again.")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Retry" }));
    await vi.waitFor(() => expect(lookupBill).toHaveBeenCalledTimes(2));
    error.mockRestore();
  });
});
