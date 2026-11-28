// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { createLedger, memoryStore } from "@sidebar/core";
import { LedgerPage } from "../src/ledger/LedgerPage";

afterEach(cleanup);

async function seeded() {
  const ledger = createLedger(memoryStore());
  await ledger.append({ task: "Check H.R. 2 in context", where: "on-device", door: "private", sent: "Nothing" });
  await ledger.append({ task: "Fetch official record", where: "lookup", door: "none", sent: "Bill number: H.R. 2, 118th Congress." });
  await ledger.append({ task: "Save to docket", where: "account", door: "none", sent: "Bill ID: us-118-hr-2" });
  return ledger;
}

const total = (label: string) => within(screen.getByText(label).parentElement!).getByTestId("total").textContent;

describe("LedgerPage", () => {
  it("shows the four totals, leaving account rows out of them", async () => {
    render(<LedgerPage ledger={await seeded()} />);
    await screen.findByText("Fetch official record");
    expect(total("Ran on this device")).toBe("1");
    expect(total("Sent to the cloud")).toBe("0");
    expect(total("Public lookups")).toBe("1");
    expect(total("Article text sent")).toBe("0");
  });

  it("lists every row with where it ran and what left the device", async () => {
    render(<LedgerPage ledger={await seeded()} />);
    expect(await screen.findByText("Save to docket")).toBeTruthy();
    expect(screen.getByText("Bill ID: us-118-hr-2")).toBeTruthy();
    expect(screen.getAllByText("On-device").length).toBeGreaterThan(0);
    expect(screen.getByText("Account")).toBeTruthy();
  });

  it("says exactly what it covers", async () => {
    render(<LedgerPage ledger={await seeded()} />);
    expect(await screen.findByText(/This lists every request Sidebar's code makes\./)).toBeTruthy();
  });

  it("clears only after an on-page confirmation", async () => {
    const ledger = await seeded();
    render(<LedgerPage ledger={ledger} />);
    await screen.findByText("Save to docket");
    fireEvent.click(screen.getByRole("button", { name: "Clear ledger" }));
    expect(await ledger.list()).toHaveLength(3);
    fireEvent.click(screen.getByRole("button", { name: "Yes, clear it" }));
    expect(await screen.findByText("The ledger is empty.")).toBeTruthy();
    expect(await ledger.list()).toHaveLength(0);
  });

  it("shows an empty state", async () => {
    render(<LedgerPage ledger={createLedger(memoryStore())} />);
    expect(await screen.findByText("The ledger is empty.")).toBeTruthy();
  });
});
