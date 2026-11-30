// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import type { RelatedResult } from "../src/panel/related";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@sidebar/ai", () => ({
  checkCandidates: vi.fn(), checkTitleFits: vi.fn(), findIssues: vi.fn(), getModelStatus: vi.fn(), judgeRelatedMany: vi.fn(),
  prepareModel: vi.fn(), warmUp: vi.fn(), cloudReason: vi.fn(), summarizeOfficial: vi.fn(), summarizeOfficialHybrid: vi.fn(),
  OnDeviceUnavailableError: class extends Error {},
  TooLongError: class extends Error {},
}));
vi.mock("../src/firebase", () => ({
  db: {}, ensureSignedIn: vi.fn(), ledger: { list: vi.fn(), append: vi.fn() }, lookupBill: vi.fn(),
  openOnTheWeb: vi.fn(), searchRelated: vi.fn(), startFirebase: vi.fn(), createWatch: vi.fn(),
}));

const { Reading, Results, PanelFooter, resultsHavePrimary } = await import("../src/panel/App");
const { articleTextSent } = await import("../src/panel/Results");

const createTab = vi.fn();
beforeEach(() => {
  createTab.mockReset();
  Object.defineProperty(navigator, "onLine", { value: true, configurable: true });
  (globalThis as Record<string, unknown>).chrome = { tabs: { create: createTab }, runtime: { getURL: (p: string) => p } };
});
afterEach(cleanup);

const none = (over: Partial<Extract<RelatedResult, { state: "none" }>> = {}): RelatedResult =>
  ({ state: "none", reason: "none-matched", judged: 3, keywords: ["landlord tax credits", "rent"], searched: ["wi", "us"], ...over });
const show = (props: Partial<Parameters<typeof Results>[0]>) =>
  render(<Results result={{ state: "empty" }} related={null} saved={new Set()} nothingSent onRetry={() => {}} onLookForRelated={() => {}} {...props} />);

describe("loading", () => {
  it("shows the reading line and a skeleton card of seven bars", () => {
    const { container } = render(<Reading label="Reading this article on your device…" />);
    expect(screen.getByText("Reading this article on your device…")).toBeTruthy();
    expect(container.querySelectorAll("[data-skeleton-bar]")).toHaveLength(7);
  });

  it("announces the reading line as a status", () => {
    render(<Reading label="Looking for related bills…" />);
    expect(screen.getByRole("status").textContent).toBe("Looking for related bills…");
  });
});

describe("looking for related bills: the loading line says what is happening", () => {
  it.each([
    [{ step: "topics" }, "Looking for related bills… finding this story's topic."],
    [{ step: "searching", places: ["wi", "us"] }, "Looking for related bills… searching Wisconsin and Congress."],
    [{ step: "searching", places: ["wi"] }, "Looking for related bills… searching Wisconsin."],
    [{ step: "searching", places: ["us"] }, "Looking for related bills… searching Congress."],
    [{ step: "judging", count: 8 }, "Looking for related bills… checking 8 official bills against the story."],
    [{ step: "judging", count: 1 }, "Looking for related bills… checking 1 official bill against the story."],
  ] as const)("%o", (stage, line) => {
    show({ related: { state: "searching", stage: stage as never } });
    expect(screen.getByRole("status").textContent).toBe(line);
    expect(screen.queryByRole("button")).toBeNull();
  });
});

describe("offline", () => {
  it("counts the bills found and reveals the numbers on request", () => {
    show({ result: { state: "offline", found: ["H.R. 1234", "S. 55"] } });
    expect(screen.getByRole("heading", { name: "You are offline" })).toBeTruthy();
    expect(screen.getByText("Sidebar can still read this article on your device. It found 2 bills. Status lookups will run when you reconnect.")).toBeTruthy();
    expect(screen.queryByText("H.R. 1234")).toBeNull();
    expect(screen.getByRole("button", { name: "Show what was found" }).getAttribute("aria-expanded")).toBe("false");
    fireEvent.click(screen.getByRole("button", { name: "Show what was found" }));
    expect(screen.getByRole("button", { name: "Show what was found" }).getAttribute("aria-expanded")).toBe("true");
    expect(screen.getByText("H.R. 1234")).toBeTruthy();
    expect(screen.getByText("S. 55")).toBeTruthy();
  });

  it("uses the singular for one bill", () => {
    show({ result: { state: "offline", found: ["H.R. 1234"] } });
    expect(screen.getByText(/It found 1 bill\. Status/)).toBeTruthy();
  });
});

describe("no number found, or none matched", () => {
  it("a story with no number keeps today's copy", () => {
    show({ result: { state: "empty" } });
    expect(screen.getByText(/Nothing has left your device\./)).toBeTruthy();
  });

  it("a story with no number, when something was sent for this article before: the prompt does not say nothing left the device", () => {
    show({ result: { state: "empty" }, nothingSent: false });
    expect(screen.getByText("Sidebar read this story on your device and found no bill cited by number. The privacy ledger shows what was sent.")).toBeTruthy();
    expect(screen.queryByText(/Nothing has left your device/)).toBeNull();
  });

  it("numbers looked up but none matched: the prompt does not say nothing left the device", () => {
    show({ result: { state: "results", cards: [], dropped: 0 } });
    expect(screen.getByText("Sidebar found possible bill numbers but could not match any to an official record, so none is shown.")).toBeTruthy();
    expect(screen.queryByText(/Nothing has left your device/)).toBeNull();
    expect(screen.getByRole("button", { name: "Look for related bills" })).toBeTruthy();
  });
});

describe("no bills found", () => {
  it("names the first topic and both places searched (mockups/States.dc.html line 64)", () => {
    show({ related: none() });
    expect(screen.getByRole("heading", { name: "No pending legislation found for this story" })).toBeTruthy();
    expect(screen.getByText('Sidebar found the topic "landlord tax credits" but no bill in Wisconsin or Congress matches it yet.')).toBeTruthy();
    // The only control is the outlined "Watch this topic"; there is still no filled (primary) action here.
    expect(screen.getAllByRole("button").map((b) => b.textContent)).toEqual(["Watch this topic"]);
  });

  it("names Wisconsin when only Wisconsin was searched", () => {
    show({ related: none({ searched: ["wi"] }) });
    expect(screen.getByText('Sidebar found the topic "landlord tax credits" but no bill in Wisconsin matches it yet.')).toBeTruthy();
  });

  it("names Congress when only Congress was searched, also when nothing was found", () => {
    show({ related: none({ reason: "nothing-found", judged: 0, searched: ["us"], keywords: ["tariffs"] }) });
    expect(screen.getByText('Sidebar found the topic "tariffs" but no bill in Congress matches it yet.')).toBeTruthy();
  });

  it.each([
    ["not-searched", { reason: "not-searched", judged: 0, searched: [] }],
    ["no first keyword", { reason: "nothing-found", judged: 0, keywords: [] }],
    ["no place searched", { reason: "nothing-found", judged: 0, searched: [] }],
  ] as const)("nothing was searched (%s): says no topic was found, claims nothing about what was sent", (_n, over) => {
    show({ related: none(over as never) });
    expect(screen.getByRole("heading", { name: "No topic found to search for" })).toBeTruthy();
    expect(screen.getByText("Sidebar could not pick out a policy topic to search for in this story, so it searched no official records.")).toBeTruthy();
    expect(screen.queryByRole("heading", { name: "No pending legislation found for this story" })).toBeNull();
    expect(screen.queryByText(/legislature|Nothing|not sent/)).toBeNull();
    expect(screen.queryByRole("button")).toBeNull();
  });
});

describe("related search failed", () => {
  it("offers Retry", () => {
    const onLookForRelated = vi.fn();
    show({ related: { state: "error", searched: [], failed: ["wi", "us"] }, onLookForRelated });
    fireEvent.click(screen.getByRole("button", { name: "Retry" }));
    expect(onLookForRelated).toHaveBeenCalledOnce();
    expect(onLookForRelated).toHaveBeenCalledWith(); // no places: the panel searches the last ones again
  });

  it("every place failed: the existing card and body, unchanged", () => {
    show({ related: { state: "error", searched: [], failed: ["wi", "us"] } });
    expect(screen.getByRole("heading", { name: "Could not search the official records" })).toBeTruthy();
    expect(screen.getByText("This story does not cite a bill number, and the search for related bills did not finish. Your article was not sent anywhere.")).toBeTruthy();
  });

  it.each([
    [["wi"], ["us"], "Sidebar searched Wisconsin but could not reach the records for Congress, so the search is not complete."],
    [["us"], ["wi"], "Sidebar searched Congress but could not reach the records for Wisconsin, so the search is not complete."],
  ] as const)("one place answered (%s), the other did not: says so, then the closing sentence; Retry is the one filled button", (searched, failed, opening) => {
    const onLookForRelated = vi.fn();
    show({ related: { state: "error", searched: [...searched], failed: [...failed] }, onLookForRelated });
    expect(screen.getByRole("heading", { name: "Could not search the official records" })).toBeTruthy();
    expect(screen.getByText(`${opening} Your article was not sent anywhere.`)).toBeTruthy();
    expect(screen.getAllByRole("button")).toHaveLength(1);
    fireEvent.click(screen.getByRole("button", { name: "Retry" }));
    expect(onLookForRelated).toHaveBeenCalledWith();
  });

  it("one place failed after the article was sent: the closing sentence points to the ledger", () => {
    show({ related: { state: "error", searched: ["wi"], failed: ["us"] }, articleSent: true });
    expect(screen.getByText("Sidebar searched Wisconsin but could not reach the records for Congress, so the search is not complete. The privacy ledger shows what was sent.")).toBeTruthy();
  });
});

describe("articleTextSent: the ledger's own rule for private text that left the device", () => {
  const r = (over: Record<string, unknown>) => ({ id: "x", at: 1, task: "t", sent: "s", ...over }) as never;
  it.each([
    ["no rows", [], false],
    ["a lookup row", [r({ where: "lookup", door: "none" })], false],
    ["a public summary in the cloud", [r({ where: "cloud", door: "public" })], false],
    ["a private on-device call", [r({ where: "on-device", door: "private" })], false],
    ["an approved (grouped) cloud call", [r({ where: "cloud", door: "private", group: "g" })], true],
    ["an unexpected ungrouped cloud call (fail closed)", [r({ where: "cloud", door: "private" })], true],
  ])("%s", (_n, rows, expected) => expect(articleTextSent(rows as never)).toBe(expected));
  it("rows that could not be read (null) count as sent", () => expect(articleTextSent(null)).toBe(true));
});

describe("related bills: where they were checked", () => {
  const related = (): RelatedResult => ({
    state: "related", judged: 2, keywords: ["rent increase notice"], searched: ["wi", "us"], failed: [],
    picks: [{ billId: "wi-2025-ab-100", title: "Rent increase notice for tenants", match: "same policy", reason: "Title and story both mention: rent.", votes: { agree: 2, asked: 2 } }],
  });

  it("a device search: 'on your device' and the On-device badge (unchanged)", () => {
    show({ related: related() });
    expect(screen.getByText(/This story does not cite a bill number\. Sidebar checked 2 official bills from Wisconsin and Congress on your device\. Showing 1 that shares this story's subject\. Check the official text before relying on them\./)).toBeTruthy();
    expect(screen.getByText("Checked on your device: 2 of 2 checks agreed (answer order rotated).")).toBeTruthy();
    expect(screen.getByText("On-device")).toBeTruthy();
    expect(screen.queryByText("Cloud")).toBeNull();
  });

  it("a cloud search: 'with the cloud model' (the rest exactly the same) and the Cloud badge only", () => {
    show({ related: related(), searchVia: "cloud" });
    expect(screen.getByText(/This story does not cite a bill number\. Sidebar checked 2 official bills from Wisconsin and Congress with the cloud model\. Showing 1 that shares this story's subject\. Check the official text before relying on them\./)).toBeTruthy();
    expect(screen.getByText("Checked with the cloud model: 2 of 2 checks agreed (answer order rotated).")).toBeTruthy();
    expect(screen.queryByText(/on your device/)).toBeNull(); // neither the sentence nor the card's agreement line
    expect(screen.getByText("Cloud")).toBeTruthy();
    expect(screen.queryByText("On-device")).toBeNull();
  });

  const intro = (s: string) => screen.getByText((_c, el) => el?.tagName === "P" && el.textContent === s);
  it.each([
    [["wi", "us"], "device", 2, "This story does not cite a bill number. Sidebar checked 2 official bills from Wisconsin and Congress on your device. Showing 1 that shares this story's subject. Check the official text before relying on them."],
    [["wi"], "device", 1, "This story does not cite a bill number. Sidebar checked 1 official bill from Wisconsin on your device. Showing 1 that shares this story's subject. Check the official text before relying on them."],
    [["us"], "cloud", 2, "This story does not cite a bill number. Sidebar checked 2 official bills from Congress with the cloud model. Showing 1 that shares this story's subject. Check the official text before relying on them."],
    [["wi"], "cloud", 4, "This story does not cite a bill number. Sidebar checked 4 official bills from Wisconsin with the cloud model. Showing 1 that shares this story's subject. Check the official text before relying on them."],
    [["us"], "device", 3, "This story does not cite a bill number. Sidebar checked 3 official bills from Congress on your device. Showing 1 that shares this story's subject. Check the official text before relying on them."],
  ] as const)("the intro names the places searched: %s, %s", (searched, via, judged, text) => {
    show({ related: { ...related(), searched: [...searched], judged } as RelatedResult, searchVia: via });
    expect(intro(text)).toBeTruthy();
    expect(screen.queryByText(/could not reach/)).toBeNull();
  });

  it("judging stopped before every bill was checked: the screen says the list may not be complete", () => {
    const STOPPED = "Sidebar could not finish checking the bills it found, so this list may not be complete.";
    show({ related: { ...related(), judged: 1, searched: ["wi"], stopped: true } as RelatedResult });
    expect(screen.getByText(STOPPED)).toBeTruthy();
    expect(screen.getByText(/Sidebar checked 1 official bill from Wisconsin on your device\./)).toBeTruthy();
    cleanup();
    show({ related: related() });
    expect(screen.queryByText(STOPPED)).toBeNull();
  });

  it("two bills shown: 'share'", () => {
    const r = related() as Extract<RelatedResult, { state: "related" }>;
    show({ related: { ...r, picks: [r.picks[0]!, { ...r.picks[0]!, billId: "wi-2025-ab-101" }] } });
    expect(intro("This story does not cite a bill number. Sidebar checked 2 official bills from Wisconsin and Congress on your device. Showing 2 that share this story's subject. Check the official text before relying on them.")).toBeTruthy();
  });

  it.each([
    [["wi"], ["us"], "Sidebar could not reach the records for Congress, so this shows Wisconsin only."],
    [["us"], ["wi"], "Sidebar could not reach the records for Wisconsin, so this shows Congress only."],
  ] as const)("one place could not be reached, bills shown from the other: one line under the intro (%s)", (searched, failed, line) => {
    show({ related: { ...related(), searched: [...searched], failed: [...failed] } as RelatedResult });
    const intro = screen.getByText(/^This story does not cite a bill number\./);
    const note = screen.getByText(line);
    expect(intro.compareDocumentPosition(note) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(screen.getByText("Rent increase notice for tenants")).toBeTruthy(); // the card itself is unchanged
  });
});

const searchRow = { id: "1", at: 1, task: "Search for related bills", where: "lookup", door: "none", sent: "Search words chosen on your device: landlord tax credits. Sidebar's server then searched Open States." } as const;

describe("panel footer", () => {
  it("says what was sent, from the ledger rows, then links to the ledger", () => {
    render(<PanelFooter rows={[searchRow]} />);
    expect(screen.getByText(/Sent from this page: topic keywords only \(landlord tax credits\)\. Article text sent: none\./)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "View privacy ledger" }));
    expect(createTab).toHaveBeenCalledWith({ url: "ledger.html" });
  });

  it("says nothing was sent when no row says otherwise (a story that was not searched)", () => {
    render(<PanelFooter rows={[]} />);
    expect(screen.getByText(/Nothing has been sent\./)).toBeTruthy();
    expect(screen.queryByText(/keywords/)).toBeNull();
  });

  it("still names the keywords when the search failed, because its row was written", () => {
    render(<PanelFooter rows={[searchRow]} />);
    expect(screen.getByText(/topic keywords only/)).toBeTruthy();
  });

  it("while searching, shows only the ledger link", () => {
    render(<PanelFooter rows={[searchRow]} searching />);
    expect(screen.queryByText(/Sent from this page|Nothing has been sent/)).toBeNull();
    expect(screen.getByRole("button", { name: "View privacy ledger" })).toBeTruthy();
  });
});

describe("resultsHavePrimary mirrors which Results branches render a filled button", () => {
  const card = { kind: "card" } as never;
  const lookupErr = { kind: "error" } as never;
  const none = { state: "none" } as never;
  const rel = { state: "related" } as never;
  const err = { state: "error" } as never;
  const table: [string, unknown, unknown, boolean, boolean][] = [
    ["no number, online: Look for related bills", { state: "empty" }, null, true, true],
    ["bills found but none matched, online: prompt", { state: "results", cards: [], dropped: 1 }, null, true, true],
    ["related search running: only the loading line (Read is hidden)", { state: "empty" }, { state: "searching", stage: { step: "topics" } }, true, false],
    ["related search failed: Retry", { state: "empty" }, err, true, true],
    ["related bills listed: links only", { state: "empty" }, rel, true, false],
    ["related none", { state: "empty" }, none, true, false],
    ["unreadable", { state: "unreadable" }, null, true, false],
    ["empty while offline: plain card", { state: "empty" }, null, false, false],
    ["offline card: Show what was found", { state: "offline", found: [] }, null, false, true],
    ["results with no cards while offline", { state: "results", cards: [], dropped: 0 }, null, false, false],
    ["bill card: Save to docket", { state: "results", cards: [card], dropped: 0 }, null, true, true],
    ["lookup error card: Retry", { state: "results", cards: [lookupErr], dropped: 0 }, null, true, true],
  ];
  it.each(table)("%s", (_n, result, related, online, expected) => {
    expect(resultsHavePrimary(result as never, related as never, online)).toBe(expected);
  });
});

describe("Watch this topic in the results", () => {
  const WATCH = "Watch this topic";
  const related = (over: Partial<Extract<RelatedResult, { state: "related" }>> = {}): RelatedResult =>
    ({ state: "related", picks: [], judged: 3, keywords: ["rent"], searched: ["wi", "us"], failed: [], ...over });

  it("is offered with the related bills and with the none-found card", () => {
    show({ related: related() });
    expect(screen.getByRole("button", { name: WATCH })).toBeTruthy();
    cleanup();
    show({ related: none() });
    expect(screen.getByRole("button", { name: WATCH })).toBeTruthy();
  });

  it("is not offered when nothing was searched, when the search failed, or when the cloud chose the words", () => {
    show({ related: none({ reason: "not-searched", judged: 0, searched: [] }) });
    expect(screen.queryByRole("button", { name: WATCH })).toBeNull();
    cleanup();
    show({ related: { state: "error", searched: [], failed: ["wi"] } });
    expect(screen.queryByRole("button", { name: WATCH })).toBeNull();
    cleanup();
    show({ related: related(), searchVia: "cloud" });
    expect(screen.queryByRole("button", { name: WATCH })).toBeNull();
  });
});
