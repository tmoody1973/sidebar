// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { BillAction, BillRecord } from "@sidebar/core";
import { DocketPage } from "../src/docket/DocketPage";
import type { DocketEntry } from "../src/docket/data";

afterEach(cleanup);

const entry = (billId: string): DocketEntry => ({ billId, lastSeenActionDate: null, lastSeenActionText: null });
const deferred = <T,>() => {
  let resolve!: (v: T) => void;
  const promise = new Promise<T>((r) => (resolve = r));
  return { promise, resolve };
};
const lookupBill = async () => Promise.reject(new Error("offline"));
const props = { lookupBill, addBill: async () => {}, removeBill: async () => {}, billHref: (id: string) => `/bill/${id}`, now: () => new Date(2026, 10, 30) };

describe("DocketPage loading", () => {
  it("ignores a slower, superseded load", async () => {
    const first = deferred<DocketEntry[]>();
    const second = deferred<DocketEntry[]>();
    const { rerender } = render(<DocketPage {...props} loadEntries={() => first.promise} />);
    rerender(<DocketPage {...props} loadEntries={() => second.promise} />);
    second.resolve([entry("us-119-hr-1"), entry("us-119-s-2")]);
    await screen.findByText("S. 2");
    first.resolve([]);
    await new Promise((r) => setTimeout(r, 20));
    expect(screen.getByText("S. 2")).toBeTruthy();
    expect(screen.queryByText("Your docket is empty")).toBeNull();
  });

  it("sets no state when a load settles after unmount", async () => {
    const pending = deferred<DocketEntry[]>();
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    const { unmount } = render(<DocketPage {...props} loadEntries={() => pending.promise} />);
    unmount();
    pending.resolve([entry("us-119-hr-1")]);
    await new Promise((r) => setTimeout(r, 20));
    expect(error).not.toHaveBeenCalled();
    error.mockRestore();
  });
});

const act = (date: string, text: string): BillAction => ({ date, text, code: null, classification: [], chamber: null });
function rec(billId: string, displayNumber: string, title: string, policyArea: string | null, actions: BillAction[]): BillRecord {
  const last = actions[actions.length - 1]!;
  return {
    billId, jurisdiction: billId.startsWith("us-") ? "us" : "wi", congressOrSession: billId.startsWith("us-") ? 119 : 2025, displayNumber, title, shortTitle: null, otherTitles: [],
    policyArea, sponsor: null, cosponsorCount: null, originChamber: billId.startsWith("us-") ? "House" : "Assembly", actions, latestAction: { date: last.date, text: last.text },
    lawNumber: null, summaryText: null, officialUrl: "https://example.gov", sessionEnded: false, source: "congress.gov", fetchedAt: 0,
  };
}
const RECORDS: Record<string, BillRecord> = {
  "us-119-hr-1234": rec("us-119-hr-1234", "H.R. 1234", "Insulin Price Cap Act", "Health", [act("2025-03-04", "Introduced in House"), act("2026-11-19", "Reported by the Committee on Energy and Commerce")]),
  "wi-2025-ab-50": rec("wi-2025-ab-50", "AB 50", "Notice period for rent increases", null, [act("2026-02-20", "Referred to committee"), act("2026-11-24", "Public hearing held")]),
};
const ENTRIES: DocketEntry[] = [
  { billId: "us-119-hr-1234", lastSeenActionDate: "2025-03-04", lastSeenActionText: "Introduced in House" },
  { billId: "wi-2025-ab-50", lastSeenActionDate: "2026-02-20", lastSeenActionText: "Referred to committee" },
  { billId: "wi-2025-sb-212", lastSeenActionDate: null, lastSeenActionText: null },
];
const fakeLookup = async (id: string) => (RECORDS[id] ? RECORDS[id] : Promise.reject(new Error("offline")));
const full = { ...props, lookupBill: fakeLookup, loadEntries: async () => ENTRIES };

describe("DocketPage states", () => {
  it("shows the loading line while it checks", () => {
    render(<DocketPage {...full} loadEntries={() => new Promise(() => {})} />);
    expect(screen.getByText("Checking each saved bill against the official record…")).toBeTruthy();
  });

  it("shows the empty state, with Download CSV disabled", async () => {
    render(<DocketPage {...full} loadEntries={async () => []} />);
    expect(await screen.findByText("Your docket is empty")).toBeTruthy();
    expect(screen.getByText("Open a news story, click Sidebar in the toolbar, read the article, then click Save to docket on a bill.")).toBeTruthy();
    expect((screen.getByRole("button", { name: "Download CSV" }) as HTMLButtonElement).disabled).toBe(true);
    expect(screen.queryByRole("region", { name: "Changed since you last looked" })).toBeNull();
  });

  it("the empty state links to the extension page only when given an href (website)", async () => {
    const first = render(<DocketPage {...full} loadEntries={async () => []} extensionHref="/setup" />);
    const link = await screen.findByRole("link", { name: "Get the extension" });
    expect(link.getAttribute("href")).toBe("/setup");
    expect(link.className).toContain("min-h-11");
    first.unmount();
    render(<DocketPage {...full} loadEntries={async () => []} />);
    await screen.findByText("Your docket is empty");
    expect(screen.queryByRole("link", { name: "Get the extension" })).toBeNull();
  });

  it("shows the error state with Retry", async () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    let calls = 0;
    render(<DocketPage {...full} loadEntries={async () => (++calls === 1 ? Promise.reject(new Error("x")) : ENTRIES)} />);
    expect(await screen.findByText("Could not load your docket")).toBeTruthy();
    expect(screen.getByText("Your saved bills are safe. Check your connection and try again.")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Retry" }));
    expect(await screen.findByText("3 bills saved.")).toBeTruthy();
    error.mockRestore();
  });

  it("shows the success state: subtitle, groups, strip lines and controls", async () => {
    render(<DocketPage {...full} />);
    expect(await screen.findByText("3 bills saved.")).toBeTruthy();
    expect(screen.getByRole("grid", { name: "Health" })).toBeTruthy();
    expect(screen.getByRole("grid", { name: "No official topic" })).toBeTruthy();
    const strip = screen.getByRole("region", { name: "Changed since you last looked" });
    expect(within(strip).getByText("Moved: Introduced → Reported by committee, Nov 19")).toBeTruthy();
    expect(within(strip).getByText("New: Public hearing held, Nov 24")).toBeTruthy();
    expect(within(strip).getByText("Could not check 1 bill for changes.")).toBeTruthy();
    expect(screen.getByRole("searchbox", { name: "Search docket" })).toBeTruthy();
    expect(screen.getByRole("radiogroup", { name: "Jurisdiction" })).toBeTruthy();
    expect(screen.getByRole("radio", { name: "All" }).getAttribute("aria-checked")).toBe("true");
    expect(screen.getByRole("radio", { name: "Federal" }).getAttribute("aria-checked")).toBe("false");
    expect(screen.getByRole("button", { name: /Stage: any/ })).toBeTruthy();
    expect(screen.getByText("Could not reach the official record")).toBeTruthy();
    for (const n of ["H.R. 1234", "AB 50", "SB 212"]) expect(screen.getByRole("button", { name: `Remove ${n} from your docket` })).toBeTruthy();
  });

  it("shows the empty strip line when nothing changed", async () => {
    const same = ENTRIES.map((e) => (RECORDS[e.billId] ? { ...e, lastSeenActionDate: RECORDS[e.billId]!.latestAction!.date, lastSeenActionText: RECORDS[e.billId]!.latestAction!.text } : e));
    render(<DocketPage {...full} loadEntries={async () => same.slice(0, 2)} />);
    expect(await screen.findByText("Nothing has changed since you last looked.")).toBeTruthy();
  });

  it("filters by search and offers to clear a search that matches nothing", async () => {
    render(<DocketPage {...full} />);
    const box = await screen.findByRole("searchbox", { name: "Search docket" });
    fireEvent.change(box, { target: { value: "insulin" } });
    expect(screen.queryByRole("grid", { name: "No official topic" })).toBeNull();
    fireEvent.change(box, { target: { value: "zzz" } });
    expect(await screen.findByText("No saved bill matches this search.")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Clear search and filters" }));
    expect(await screen.findByRole("grid", { name: "Health" })).toBeTruthy();
  });
});

describe("DocketPage remove", () => {
  it("asks first, then removes the row at once", async () => {
    const removeBill = vi.fn(() => new Promise<void>(() => {}));
    render(<DocketPage {...full} removeBill={removeBill} />);
    fireEvent.click(await screen.findByRole("button", { name: "Remove AB 50 from your docket" }));
    expect(await screen.findByText("Remove AB 50 from your docket?")).toBeTruthy();
    expect(removeBill).not.toHaveBeenCalled();
    fireEvent.click(within(screen.getByRole("alertdialog")).getByRole("button", { name: "Remove" }));
    await waitFor(() => expect(screen.queryByRole("button", { name: "Remove AB 50 from your docket" })).toBeNull());
    expect(removeBill).toHaveBeenCalledWith("wi-2025-ab-50");
  });

  it("puts the row back with a message when the delete is rejected", async () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    render(<DocketPage {...full} removeBill={async () => Promise.reject(new Error("denied"))} />);
    fireEvent.click(await screen.findByRole("button", { name: "Remove AB 50 from your docket" }));
    fireEvent.click(within(await screen.findByRole("alertdialog")).getByRole("button", { name: "Remove" }));
    expect(await screen.findByText("Could not remove AB 50. Try again.")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Remove AB 50 from your docket" })).toBeTruthy();
    error.mockRestore();
  });
});

describe("DocketPage add by number", () => {
  it("shows a field message for a number that does not parse and never looks it up", async () => {
    const lookup = vi.fn(fakeLookup);
    render(<DocketPage {...full} lookupBill={lookup} />);
    await screen.findByText("3 bills saved.");
    lookup.mockClear();
    fireEvent.click(screen.getByRole("button", { name: "Add bill by number" }));
    const dialog = await screen.findByRole("dialog");
    fireEvent.change(within(dialog).getByRole("textbox", { name: "Bill number" }), { target: { value: "insulin" } });
    fireEvent.click(within(dialog).getByRole("button", { name: "Add to docket" }));
    expect(await within(dialog).findByText("That does not look like a bill number. Try H.R. 1234, S. 456, AB 50 or SB 301.")).toBeTruthy();
    expect(lookup).not.toHaveBeenCalled();
  });

  it("saves a bill that resolves and announces it", async () => {
    const addBill = vi.fn(async () => {});
    const lookup = async (id: string) => (id === "us-119-hr-5" ? rec(id, "H.R. 5", "Sample Records Act", null, [act("2026-11-02", "Introduced in House")]) : fakeLookup(id));
    render(<DocketPage {...full} lookupBill={lookup} addBill={addBill} />);
    await screen.findByText("3 bills saved.");
    fireEvent.click(screen.getByRole("button", { name: "Add bill by number" }));
    const dialog = await screen.findByRole("dialog");
    fireEvent.change(within(dialog).getByRole("textbox", { name: "Bill number" }), { target: { value: "H.R. 5" } });
    fireEvent.click(within(dialog).getByRole("button", { name: "Add to docket" }));
    expect(await screen.findByText("Saved H.R. 5. Only the bill number was sent.")).toBeTruthy();
    expect(addBill).toHaveBeenCalledTimes(1);
    expect(await screen.findByText("Sample Records Act")).toBeTruthy();
    expect(screen.getByText("4 bills saved.")).toBeTruthy();
  });
});
