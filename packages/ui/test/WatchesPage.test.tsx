// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { MEMBERS_US, type BillAction, type BillRecord } from "@sidebar/core";
import { WatchesPage, type WatchesPageProps } from "../src/watches/WatchesPage";
import type { Watch } from "../src/watches/format";

afterEach(cleanup);

const NOW = new Date(2026, 10, 30, 12, 0);
const at = (m: number, d: number, h = 2) => new Date(2026, m, d, h, 0);
const act = (date: string, text: string): BillAction => ({ date, text, code: null, classification: [], chamber: null });
function rec(billId: string, displayNumber: string, title: string, latest: string, origin: BillRecord["originChamber"]): BillRecord {
  return {
    billId, jurisdiction: billId.startsWith("us-") ? "us" : "wi", congressOrSession: billId.startsWith("us-") ? 119 : 2025, displayNumber, title, shortTitle: null, otherTitles: [],
    sponsor: null, cosponsorCount: null, originChamber: origin, actions: [act(latest, "Introduced")], latestAction: { date: latest, text: "Introduced" },
    lawNumber: null, summaryText: null, officialUrl: "https://example.gov", sessionEnded: false, source: "congress.gov", fetchedAt: 0,
  };
}
const RECORDS: Record<string, BillRecord> = {
  "us-119-hr-1234": rec("us-119-hr-1234", "H.R. 1234", "Insulin Price Cap Act", "2026-11-19", "House"),
  "us-119-s-456": rec("us-119-s-456", "S. 456", "Prescription Price Transparency Act", "2026-10-02", "Senate"),
  "wi-2025-sb-212": rec("wi-2025-sb-212", "SB 212", "Local rent regulation authority", "2026-01-30", "Senate"),
};
const watches = (): Watch[] => [
  { id: "w-rent", keywords: ["rent increases", "tenant notice"], where: "both", from: "article", paused: false, createdAt: at(10, 24, 9), lastRunAt: at(10, 30), skipped: [],
    matches: [{ billId: "wi-2025-sb-212", title: "Local rent regulation authority", foundAt: at(10, 25) }] },
  { id: "w-ins", keywords: ["insulin prices"], where: "us", from: "typed", paused: false, createdAt: at(10, 20, 9), lastRunAt: at(10, 30), skipped: [],
    matches: [
      { billId: "us-119-hr-1234", title: "Insulin Price Cap Act", foundAt: at(10, 10) },
      { billId: "us-119-s-456", title: "Prescription Price Transparency Act", foundAt: at(10, 10) },
    ] },
];
const deferred = <T,>() => {
  let resolve!: (v: T) => void;
  let reject!: (e: unknown) => void;
  const promise = new Promise<T>((res, rej) => ((resolve = res), (reject = rej)));
  return { promise, resolve, reject };
};

function props(over: Partial<WatchesPageProps> = {}): WatchesPageProps {
  return {
    loadWatches: async () => watches(),
    createWatch: vi.fn(async () => ({ watchId: "w-new", matches: 2, existing: false })),
    setPaused: vi.fn(async () => {}),
    dismiss: vi.fn(async () => {}),
    deleteWatch: vi.fn(async () => {}),
    lookupBill: async (id: string) => (RECORDS[id] ? RECORDS[id] : Promise.reject(new Error("offline"))),
    savedIds: async () => new Set<string>(),
    addBill: vi.fn(async () => {}),
    billHref: (id: string) => `/bill/${id}`,
    members: MEMBERS_US,
    now: () => NOW,
    ...over,
  };
}
const ready = async (over: Partial<WatchesPageProps> = {}) => {
  const p = props(over);
  render(<WatchesPage {...p} />);
  await screen.findByRole("heading", { level: 2, name: "Rent increases and tenant notice" });
  return p;
};
const type = (text: string) => fireEvent.change(screen.getByRole("textbox", { name: "Keywords" }), { target: { value: text } });
const submit = () => fireEvent.click(screen.getByRole("button", { name: "Create watch" }));

describe("states", () => {
  it("loading: the form, a line of text, and skeleton cards", () => {
    render(<WatchesPage {...props({ loadWatches: () => new Promise(() => {}) })} />);
    expect(screen.getByText("Loading your topic watches…")).toBeTruthy();
    expect(screen.getByRole("region", { name: "New watch" })).toBeTruthy();
    expect(document.querySelector('[aria-busy="true"]')).toBeTruthy();
  });

  it("empty: says what a watch is", async () => {
    render(<WatchesPage {...props({ loadWatches: async () => [] })} />);
    expect(await screen.findByRole("heading", { level: 2, name: "You have no topic watches yet" })).toBeTruthy();
    expect(screen.getByText(/Type a few words about an issue, such as school funding/)).toBeTruthy();
  });

  it("error: reassures and retries", async () => {
    const load = vi.fn().mockRejectedValueOnce(new Error("down")).mockResolvedValue(watches());
    vi.spyOn(console, "error").mockImplementation(() => {});
    render(<WatchesPage {...props({ loadWatches: load })} />);
    expect(await screen.findByText("Could not load your topic watches")).toBeTruthy();
    expect(screen.getByText("Your watches are safe. Check your connection and try again.")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Retry" }));
    expect(await screen.findByRole("heading", { level: 2, name: "Insulin prices" })).toBeTruthy();
  });

  it("success: the design's names, meta lines and rows", async () => {
    await ready();
    expect(screen.getByRole("heading", { level: 1, name: "Topic watches" })).toBeTruthy();
    expect(screen.getByText("Follow an issue without knowing a bill number. Checked every night.")).toBeTruthy();
    expect(screen.getByText("Congress and Wisconsin · last checked today, 2:00 AM · from an article you read Nov 24")).toBeTruthy();
    expect(screen.getByText("Congress · last checked today, 2:00 AM")).toBeTruthy();
    const link = await screen.findByRole("link", { name: "H.R. 1234 · Insulin Price Cap Act" });
    expect(link.getAttribute("href")).toBe("/bill/us-119-hr-1234");
    expect(screen.getAllByRole("heading", { level: 2 })).toHaveLength(2);
  });

  it("tags a bill with a later official action Moved and the rest New, both in words", async () => {
    await ready();
    const moved = (await screen.findByRole("link", { name: /H\.R\. 1234/ })).closest("div[data-match]") as HTMLElement;
    expect(within(moved).getByText("Moved")).toBeTruthy();
    const fresh = screen.getByRole("link", { name: /SB 212/ }).closest("div[data-match]") as HTMLElement;
    expect(within(fresh).getByText("New")).toBeTruthy();
  });

  it("a watch with no matches says it will check again tonight", async () => {
    render(<WatchesPage {...props({ loadWatches: async () => [{ ...watches()[0]!, matches: [] }] })} />);
    expect(await screen.findByText("No bill matches these words yet. Sidebar checks again tonight.")).toBeTruthy();
  });
});

describe("rows", () => {
  it("a failed lookup still shows the number and index title, tagged New, with the unreachable note", async () => {
    const lookupBill = async (id: string) => (id === "us-119-s-456" ? Promise.reject(new Error("offline")) : RECORDS[id]!);
    await ready({ lookupBill });
    const row = (await screen.findByRole("link", { name: "S. 456 · Prescription Price Transparency Act" })).closest("div[data-match]") as HTMLElement;
    expect(within(row).getByText("Could not reach the official record")).toBeTruthy();
    expect(within(row).getByText("New")).toBeTruthy();
    expect((within(row).getByRole("button", { name: "Add to docket" }) as HTMLButtonElement).disabled).toBe(true);
  });

  it("a bill already in the docket shows a disabled In your docket instead", async () => {
    await ready({ savedIds: async () => new Set(["us-119-hr-1234"]) });
    const row = (await screen.findByRole("link", { name: /H\.R\. 1234/ })).closest("div[data-match]") as HTMLElement;
    await waitFor(() => expect((within(row).getByRole("button", { name: "In your docket" }) as HTMLButtonElement).disabled).toBe(true));
    // It must look disabled (grey fill, no blue border), while its text keeps contrast (#475467 on #F0F2F5 is in contrast.test.ts).
    const cls = within(row).getByRole("button", { name: "In your docket" }).className;
    expect(cls).toContain("bg-[#F0F2F5]");
    expect(cls).toContain("text-[#475467]");
    expect(cls).not.toContain("border-[#1F4FD8]");
  });

  it("Add to docket saves the looked-up record and says only the number was sent", async () => {
    const p = await ready();
    const row = (await screen.findByRole("link", { name: /H\.R\. 1234/ })).closest("div[data-match]") as HTMLElement;
    fireEvent.click(within(row).getByRole("button", { name: "Add to docket" }));
    await waitFor(() => expect(p.addBill).toHaveBeenCalledWith(RECORDS["us-119-hr-1234"]));
    expect(await screen.findByText("Saved H.R. 1234. Only the bill number was sent.")).toBeTruthy();
    expect(within(row).getByRole("button", { name: "In your docket" })).toBeTruthy();
  });

  it("Dismiss removes the row and keeps it gone", async () => {
    const p = await ready();
    const row = (await screen.findByRole("link", { name: /SB 212/ })).closest("div[data-match]") as HTMLElement;
    fireEvent.click(within(row).getByRole("button", { name: 'Dismiss SB 212 from "Rent increases and tenant notice"' }));
    await waitFor(() => expect(screen.queryByRole("link", { name: /SB 212/ })).toBeNull());
    expect(p.dismiss).toHaveBeenCalledWith("w-rent", "wi-2025-sb-212");
  });

  it("a failed Dismiss puts the row back with a message", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    await ready({ dismiss: async () => Promise.reject(new Error("no")) });
    const row = (await screen.findByRole("link", { name: /SB 212/ })).closest("div[data-match]") as HTMLElement;
    fireEvent.click(within(row).getByRole("button", { name: /Dismiss SB 212/ }));
    expect(await screen.findByText("Could not dismiss. Try again.")).toBeTruthy();
    expect(await screen.findByRole("link", { name: /SB 212/ })).toBeTruthy();
  });
});

describe("pause and delete", () => {
  it("Pause becomes Resume, and back", async () => {
    const p = await ready();
    const card = screen.getByRole("heading", { level: 2, name: "Insulin prices" }).closest("section") as HTMLElement;
    fireEvent.click(within(card).getByRole("button", { name: "Pause" }));
    expect(await within(card).findByRole("button", { name: "Resume" })).toBeTruthy();
    expect(p.setPaused).toHaveBeenCalledWith("w-ins", true);
    expect(within(card).getByText(/paused/)).toBeTruthy();
    fireEvent.click(within(card).getByRole("button", { name: "Resume" }));
    expect(await within(card).findByRole("button", { name: "Pause" })).toBeTruthy();
  });

  it("a failed Pause rolls back and says so", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    await ready({ setPaused: async () => Promise.reject(new Error("no")) });
    const card = screen.getByRole("heading", { level: 2, name: "Insulin prices" }).closest("section") as HTMLElement;
    fireEvent.click(within(card).getByRole("button", { name: "Pause" }));
    expect(await screen.findByText("Could not pause. Try again.")).toBeTruthy();
    expect(within(card).getByRole("button", { name: "Pause" })).toBeTruthy();
  });

  it("Delete asks first; Cancel deletes nothing", async () => {
    const p = await ready();
    const card = screen.getByRole("heading", { level: 2, name: "Insulin prices" }).closest("section") as HTMLElement;
    fireEvent.click(within(card).getByRole("button", { name: "Delete" }));
    const dialog = await screen.findByRole("alertdialog");
    expect(within(dialog).getByText('Delete the watch "Insulin prices"?')).toBeTruthy();
    expect(within(dialog).getByText("Its keywords and listed bills are deleted from your account. Bills in your docket stay.")).toBeTruthy();
    fireEvent.click(within(dialog).getByRole("button", { name: "Cancel" }));
    await waitFor(() => expect(screen.queryByRole("alertdialog")).toBeNull());
    expect(p.deleteWatch).not.toHaveBeenCalled();
    expect(screen.getByRole("heading", { level: 2, name: "Insulin prices" })).toBeTruthy();
  });

  it("confirming Delete removes the card", async () => {
    const p = await ready();
    fireEvent.click(within(screen.getByRole("heading", { level: 2, name: "Insulin prices" }).closest("section") as HTMLElement).getByRole("button", { name: "Delete" }));
    const dialog = await screen.findByRole("alertdialog");
    fireEvent.click(within(dialog).getByRole("button", { name: "Delete" }));
    await waitFor(() => expect(screen.queryByRole("heading", { level: 2, name: "Insulin prices" })).toBeNull());
    expect(p.deleteWatch).toHaveBeenCalledWith("w-ins");
  });
});

describe("creating a watch", () => {
  it("sends the words and the place, then says what was found and shows the new card", async () => {
    const after = deferred<Watch[]>();
    const load = vi.fn().mockResolvedValueOnce(watches()).mockReturnValueOnce(after.promise);
    const p = await ready({ loadWatches: load });
    type("school funding, voucher");
    submit();
    await waitFor(() => expect(p.createWatch).toHaveBeenCalledWith({ keywords: ["school funding", "voucher"], where: "both", from: "typed" }));
    after.resolve([{ ...watches()[1]!, id: "w-new", keywords: ["school funding", "voucher"], matches: [] }, ...watches()]);
    expect(await screen.findByText('Watching "School funding and voucher". 2 matching bills found now.')).toBeTruthy();
    expect(await screen.findByRole("heading", { level: 2, name: "School funding and voucher" })).toBeTruthy();
  });

  it("says singular for one match and names an existing watch", async () => {
    const one = props({ createWatch: vi.fn(async () => ({ watchId: "w", matches: 1, existing: false })) });
    render(<WatchesPage {...one} />);
    await screen.findByRole("heading", { level: 2, name: "Insulin prices" });
    type("housing");
    submit();
    expect(await screen.findByText('Watching "Housing". 1 matching bill found now.')).toBeTruthy();
  });

  it("an existing watch is reported, not duplicated", async () => {
    await ready({ createWatch: async () => ({ watchId: "w-ins", matches: 0, existing: true }) });
    type("insulin prices");
    submit();
    expect(await screen.findByText('You already watch "Insulin prices".')).toBeTruthy();
  });

  it("uses the chosen place", async () => {
    const p = await ready();
    fireEvent.click(screen.getByRole("button", { name: /Where/ }));
    fireEvent.click(await screen.findByRole("option", { name: "Wisconsin" }));
    type("housing");
    submit();
    await waitFor(() => expect(p.createWatch).toHaveBeenCalledWith({ keywords: ["housing"], where: "wi", from: "typed" }));
  });

  it.each([
    ["", "Enter a few words about an issue, such as school funding."],
    [" , ", "Enter a few words about an issue, such as school funding."],
    ["the bill", '"the bill" has no topic word. Add a word about the issue, such as housing.'],
    ["act", '"act" has no topic word. Add a word about the issue, such as housing.'],
    ['"insulin" prices', '""insulin" prices" can use only letters, numbers, spaces, hyphens and apostrophes.'],
    ["price: cap", '"price: cap" can use only letters, numbers, spaces, hyphens and apostrophes.'],
    ["x".repeat(41), `"${"x".repeat(20)}…" is too long. Keep each phrase under 40 characters.`],
    ["a1, b1, c1, d1, e1, f1", "Use at most five phrases, separated by commas."],
    ["Sen. Baldwin", `"Sen. Baldwin" looks like a lawmaker's name. Topic watches follow issues, not people.`],
    ["Tammy Baldwin", `"Tammy Baldwin" looks like a lawmaker's name. Topic watches follow issues, not people.`],
    ["Bernie Sanders", `"Bernie Sanders" looks like a lawmaker's name. Topic watches follow issues, not people.`],
  ])("shows a message and never calls the server for %j", async (text, message) => {
    const p = await ready();
    type(text);
    submit();
    expect(await screen.findByText(message)).toBeTruthy();
    expect(p.createWatch).not.toHaveBeenCalled();
  });

  it("shows the server's message for a refused watch", async () => {
    const error = Object.assign(new Error("You have 10 topic watches. Delete one to add another."), { code: "functions/resource-exhausted" });
    await ready({ createWatch: async () => Promise.reject(error) });
    type("housing");
    submit();
    expect(await screen.findByText("You have 10 topic watches. Delete one to add another.")).toBeTruthy();
  });

  it("says nothing was saved when the call fails otherwise", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    await ready({ createWatch: async () => Promise.reject(new Error("network")) });
    type("housing");
    submit();
    expect(await screen.findByText("Could not create the watch. Nothing was saved. Try again.")).toBeTruthy();
  });

  it("states that the words are saved with the account, and shows a pending label", async () => {
    const wait = deferred<{ watchId: string; matches: number; existing: boolean }>();
    await ready({ createWatch: () => wait.promise });
    expect(screen.getByText(/Saved to your Sidebar account and checked against official records every night/)).toBeTruthy();
    type("housing");
    submit();
    expect(await screen.findByRole("button", { name: "Checking the official records…" })).toBeTruthy();
    wait.resolve({ watchId: "w", matches: 0, existing: false });
  });
});

describe("accessibility", () => {
  it("has the form region, the keywords textbox and one create button", async () => {
    await ready();
    expect(screen.getByRole("region", { name: "New watch" })).toBeTruthy();
    expect(screen.getByRole("textbox", { name: "Keywords" })).toBeTruthy();
    expect(screen.getAllByRole("button", { name: "Create watch" })).toHaveLength(1);
  });
});
