// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { createLedger, memoryStore } from "@sidebar/core";
import { LedgerPage } from "../src/ledger/LedgerPage";
import * as download from "../src/download";

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

const NOW = () => new Date(2026, 10, 30, 12);

async function seeded() {
  const ledger = createLedger(memoryStore());
  await ledger.append({ task: "Check H.R. 2 in context", where: "on-device", door: "private", sent: "Nothing" });
  await ledger.append({ task: "Fetch official record", where: "lookup", door: "none", sent: "Bill number: H.R. 2, 118th Congress." });
  await ledger.append({ task: "Save to docket", where: "account", door: "none", sent: "Bill ID: us-118-hr-2" });
  return ledger;
}

const total = (label: string) => within(screen.getByText(label).parentElement!).getByTestId("total").textContent;
const button = (name: string) => screen.getByRole("button", { name }) as HTMLButtonElement;

describe("LedgerPage", () => {
  it("shows the four totals, leaving account rows out of them", async () => {
    render(<LedgerPage ledger={await seeded()} now={NOW} />);
    await screen.findByText("Fetch official record");
    expect(total("Ran on this device")).toBe("1");
    expect(total("Sent to the cloud")).toBe("0");
    expect(total("Public record lookups")).toBe("1");
    expect(total("Article text sent")).toBe("0");
  });

  it("counts a grouped private cloud row once", async () => {
    const ledger = createLedger(memoryStore());
    await ledger.append({ task: "Answer question", where: "cloud", door: "private", sent: "Question", group: "g1" });
    await ledger.append({ task: "Answer question", where: "cloud", door: "private", sent: "Bill text", group: "g1" });
    render(<LedgerPage ledger={ledger} now={NOW} />);
    await screen.findAllByText("Answer question");
    expect(total("Sent to the cloud")).toBe("2");
    expect(total("Article text sent")).toBe("1");
  });

  it("lists every row with its time, task, where it ran and what left the device", async () => {
    render(<LedgerPage ledger={await seeded()} now={NOW} />);
    expect(await screen.findByText("Save to docket")).toBeTruthy();
    for (const name of ["Time", "Task", "Ran where", "What left this device"]) expect(screen.getByRole("columnheader", { name })).toBeTruthy();
    expect(screen.getByRole("grid", { name: "Every request Sidebar's code made" })).toBeTruthy();
    expect(screen.getByText("Bill ID: us-118-hr-2")).toBeTruthy();
    expect(screen.getAllByText("On-device").length).toBeGreaterThan(0);
    expect(screen.getByText("Account")).toBeTruthy();
    expect(document.querySelector("time[datetime]")).toBeTruthy();
  });

  it("shows text as text, never as markup", async () => {
    const ledger = createLedger(memoryStore());
    await ledger.append({ task: "Search related bills", where: "lookup", door: "public", sent: "<b>bold</b> Policy areas: A; B." });
    render(<LedgerPage ledger={ledger} now={NOW} />);
    expect(await screen.findByText("<b>bold</b> Policy areas: A; B.")).toBeTruthy();
  });

  it("says what it covers and renders the note", async () => {
    render(<LedgerPage ledger={await seeded()} note="This list covers this website only." now={NOW} />);
    expect(await screen.findByText("Every AI call and every request, and exactly what was sent.")).toBeTruthy();
    expect(screen.getByText(/Firebase's own background traffic/)).toBeTruthy();
    expect(screen.getByText("This list covers this website only.")).toBeTruthy();
  });

  it("clears only after the dialog is confirmed", async () => {
    const ledger = await seeded();
    render(<LedgerPage ledger={ledger} now={NOW} />);
    await screen.findByText("Save to docket");
    fireEvent.click(button("Clear log"));
    const dialog = await screen.findByRole("alertdialog");
    expect(within(dialog).getByText("Clear the privacy ledger?")).toBeTruthy();
    expect(within(dialog).getByText(/It cannot be undone/)).toBeTruthy();
    fireEvent.click(within(dialog).getByRole("button", { name: "Cancel" }));
    await waitFor(() => expect(screen.queryByRole("alertdialog")).toBeNull());
    expect(await ledger.list()).toHaveLength(3);
    fireEvent.click(button("Clear log"));
    fireEvent.click(within(await screen.findByRole("alertdialog")).getByRole("button", { name: "Clear log" }));
    expect(await screen.findByText("Nothing has been logged yet")).toBeTruthy();
    expect(await ledger.list()).toHaveLength(0);
    expect(total("Ran on this device")).toBe("0");
  });

  it("exports the rows as a CSV download", async () => {
    const spy = vi.spyOn(download, "downloadText").mockImplementation(() => undefined);
    render(<LedgerPage ledger={await seeded()} now={NOW} />);
    await screen.findByText("Save to docket");
    fireEvent.click(button("Export log"));
    expect(spy).toHaveBeenCalledTimes(1);
    const [name, text, type] = spy.mock.calls[0]!;
    expect(name).toBe("sidebar-privacy-ledger-2026-11-30.csv");
    expect(text).toContain("Time,Task,Ran where,What left this device");
    expect(type).toContain("text/csv");
  });

  it("shows an empty state with both buttons disabled", async () => {
    render(<LedgerPage ledger={createLedger(memoryStore())} now={NOW} />);
    expect(await screen.findByText("Nothing has been logged yet")).toBeTruthy();
    expect(screen.getByText("Each time Sidebar runs a model or sends a request, a row appears here with exactly what was sent.")).toBeTruthy();
    expect(button("Export log").disabled).toBe(true);
    expect(button("Clear log").disabled).toBe(true);
  });

  it("shows the loading state while the log is read", () => {
    const ledger = { ...createLedger(memoryStore()), list: () => new Promise<never>(() => undefined) };
    render(<LedgerPage ledger={ledger} now={NOW} />);
    expect(screen.getByText("Reading the privacy ledger on this device…")).toBeTruthy();
    expect(button("Clear log").disabled).toBe(true);
  });

  it("shows an error with Retry when the log cannot be read, and never clears it", async () => {
    const base = createLedger(memoryStore());
    const clear = vi.fn(base.clear);
    let fail = true;
    const ledger = { ...base, clear, list: () => (fail ? Promise.reject(new Error("corrupt")) : base.list()) };
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    render(<LedgerPage ledger={ledger} now={NOW} />);
    expect(await screen.findByText("Could not read the privacy ledger")).toBeTruthy();
    expect(screen.getByText("Nothing was deleted. The log is still stored on this device.")).toBeTruthy();
    expect(button("Clear log").disabled).toBe(true);
    fail = false;
    fireEvent.click(button("Retry"));
    expect(await screen.findByText("Nothing has been logged yet")).toBeTruthy();
    expect(clear).not.toHaveBeenCalled();
  });

  it("shows the reading-trail section with its honest empty text", async () => {
    render(<LedgerPage ledger={await seeded()} now={NOW} />);
    expect(await screen.findByRole("heading", { name: "Reading trail" })).toBeTruthy();
    expect(screen.getByText("Stored on this device only")).toBeTruthy();
    expect(screen.getByText("Which articles led you to which bills.")).toBeTruthy();
    expect(screen.getByText("Sidebar does not keep a reading trail yet. When it does, the list will stay on this device.")).toBeTruthy();
  });

  it("keeps every row and says so when clearing fails", async () => {
    const base = await seeded();
    const ledger = { ...base, clear: () => Promise.reject(new Error("storage refused")) };
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    render(<LedgerPage ledger={ledger} now={NOW} />);
    await screen.findByText("Save to docket");
    fireEvent.click(button("Clear log"));
    fireEvent.click(within(await screen.findByRole("alertdialog")).getByRole("button", { name: "Clear log" }));
    expect((await screen.findByRole("alert")).textContent).toBe("Could not clear the privacy ledger. Nothing was deleted. Try again.");
    expect(screen.getByText("Save to docket")).toBeTruthy();
    expect(screen.getByText("Fetch official record")).toBeTruthy();
    expect(await base.list()).toHaveLength(3);
  });

  it("exports every row with its current, amended text", async () => {
    const ledger = await seeded();
    const [account] = await ledger.list();
    await ledger.amend(account!.id, { sent: "Bill ID: us-118-hr-2 (amended)" });
    const spy = vi.spyOn(download, "downloadText").mockImplementation(() => undefined);
    render(<LedgerPage ledger={ledger} now={NOW} />);
    await screen.findByText("Bill ID: us-118-hr-2 (amended)");
    fireEvent.click(button("Export log"));
    const text = spy.mock.calls[0]![1];
    expect(text.split("\r\n").filter(Boolean)).toHaveLength(4);
    for (const task of ["Check H.R. 2 in context", "Fetch official record", "Save to docket"]) expect(text).toContain(task);
    expect(text).toContain("Bill number: H.R. 2, 118th Congress.");
    expect(text).toContain("Bill ID: us-118-hr-2 (amended)");
    expect(text).not.toContain("Bill ID: us-118-hr-2\r\n");
  });
});
