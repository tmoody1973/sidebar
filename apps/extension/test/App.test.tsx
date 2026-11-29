// @vitest-environment jsdom
// Renders the real App. Mocks sit at module boundaries only (Firebase, the on-device model, reading the tab,
// the docket store); sentSummary, runPipeline, findRelated, Results and PanelFooter are the real ones.
import { act, cleanup, configure, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createLedger, fromCongressGov, lookupSent, memoryStore, searchSent, type BillRecord } from "@sidebar/core";
import { fixture } from "../../../packages/core/test/load";

// A slow CI runner can exceed the 1000 ms default of findBy*/waitFor. Vitest isolates each file (default), so this does not leak.
configure({ asyncUtilTimeout: 5000 });

const hoisted = vi.hoisted(() => ({ ledger: null as unknown as ReturnType<typeof createLedger>, store: null as unknown as ReturnType<typeof memoryStore> }));

vi.mock("@sidebar/ai", () => ({
  checkCandidates: vi.fn(), checkTitleFits: vi.fn(), findIssues: vi.fn(), getModelStatus: vi.fn(), judgeRelatedMany: vi.fn(),
  prepareModel: vi.fn(), warmUp: vi.fn(), cloudReason: vi.fn(), summarizeOfficial: vi.fn(), summarizeOfficialHybrid: vi.fn(),
  OnDeviceUnavailableError: class extends Error {},
  TooLongError: class extends Error {},
}));
vi.mock("../src/firebase", () => ({
  db: {},
  ensureSignedIn: vi.fn(async () => "uid-1"),
  get ledger() {
    return hoisted.ledger;
  },
  lookupBill: vi.fn(), openOnTheWeb: vi.fn(), searchRelated: vi.fn(), startFirebase: vi.fn(async () => {}),
}));
vi.mock("../src/panel/readPage", () => ({ readActivePage: vi.fn() }));
vi.mock("@sidebar/ui", async (importOriginal) => ({ ...(await importOriginal<typeof import("@sidebar/ui")>()), listDocket: vi.fn(async () => []) }));

const ai = await import("@sidebar/ai");
const fb = await import("../src/firebase");
const { readActivePage } = await import("../src/panel/readPage");
const { App } = await import("../src/panel/App");

const NOW = new Date("2025-07-10T12:00:00Z");
const hr1 = (): BillRecord => ({
  ...fromCongressGov(fixture("congress-hr1.json"), fixture("congress-hr1-actions.json"), fixture("congress-hr1-summaries.json"), fixture("congress-hr1-cosponsors.json"), NOW, fixture("congress-hr1-titles.json")),
  summaryText: null,
});
const pad = (s: string) => `${s} ${"The story continues with more reporting on the debate in Washington. ".repeat(4)}`;
const BILL_STORY = { title: "House passes budget bill", text: pad("The House passed H.R. 1 on Thursday after a long night of votes."), published: "2025-07-04T10:00:00Z" };
const NO_NUMBER_STORY = { title: "Renters face new notice rules", text: pad("Landlords in Wisconsin must now give more notice before a rent increase, renters said.") };

const BILL_ONLY = "Sent from this page: the bill number only. Article text sent: none.";
const LOADING = "Reading this article on your device…";
const setOnLine = (value: boolean) => Object.defineProperty(navigator, "onLine", { value, configurable: true });

// The real ledger row the real lookupBill writes, then the answer (or failure) from the server.
const lookupWrites = (answer: () => Promise<BillRecord>) =>
  vi.mocked(fb.lookupBill).mockImplementation(async () => {
    await hoisted.ledger.append({ task: "Fetch official record", where: "lookup", door: "none", sent: lookupSent("H.R. 1, 119th Congress", "Congress.gov") });
    return answer();
  });

const footer = () => screen.getByRole("button", { name: "View privacy ledger" }).parentElement!;

async function readArticle() {
  render(<App />);
  fireEvent.click(await screen.findByRole("button", { name: "Read this article" }));
}

beforeEach(() => {
  hoisted.store = memoryStore();
  hoisted.ledger = createLedger(hoisted.store);
  setOnLine(true);
  vi.mocked(ai.getModelStatus).mockResolvedValue("available" as never);
  vi.mocked(ai.warmUp).mockResolvedValue(undefined as never);
  vi.mocked(ai.checkCandidates).mockImplementation((async ({ items }: { items: unknown[] }) => items.map(() => ({ isBill: true, jurisdiction: "US" }))) as never);
  vi.mocked(ai.checkTitleFits).mockImplementation((async (items: unknown[]) => items.map(() => ({ fit: "fits", votes: { agree: 2, asked: 2 } }))) as never);
  vi.mocked(readActivePage).mockResolvedValue(BILL_STORY);
  (globalThis as Record<string, unknown>).chrome = { tabs: { create: vi.fn() }, runtime: { getURL: (p: string) => p }, storage: { local: { get: async () => ({}) } } };
});
afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe("App footer", () => {
  it("(a) a story citing one bill: the footer names the bill number, from the lookup's ledger row", async () => {
    lookupWrites(async () => hr1());
    await readArticle();
    expect(await screen.findByRole("heading", { name: "H.R. 1" })).toBeTruthy();
    expect(footer().textContent).toContain(BILL_ONLY);
  });

  it("(b) no bill number: while the search runs the footer shows only the ledger link, then it names the keywords", async () => {
    vi.mocked(readActivePage).mockResolvedValue(NO_NUMBER_STORY);
    vi.mocked(ai.checkCandidates).mockResolvedValue([] as never);
    vi.mocked(ai.findIssues).mockResolvedValue({ topics: ["rent increase notice"], jurisdiction: "Wisconsin", lawmakers: [] } as never);
    let finish: (v: never[]) => void = () => {};
    vi.mocked(fb.searchRelated).mockImplementation(async (input) => {
      await hoisted.ledger.append({ task: "Search for related bills", where: "lookup", door: "none", sent: searchSent(input.keywords, input.memberIds, "Open States") });
      return new Promise((resolve) => (finish = resolve));
    });
    await readArticle();
    const look = await screen.findByRole("button", { name: "Look for related bills" });
    expect(footer().textContent).toContain("Nothing has been sent.");
    fireEvent.click(look);
    expect(await screen.findByText("Looking for related bills…")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Read this article" })).toBeNull(); // a second read mid-search would mix the rows
    expect(footer().textContent).toBe("View privacy ledger");
    await act(async () => finish([]));
    expect(await screen.findByRole("heading", { name: "No pending legislation found for this story" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Read this article" })).toBeTruthy();
    expect(footer().textContent).toContain("Sent from this page: topic keywords only (rent increase notice). Article text sent: none.");
  });

  it("(c) lookup fails, then Retry while offline: the footer still names the bill number sent by the first read", async () => {
    lookupWrites(async () => {
      throw Object.assign(new Error("deadline exceeded"), { code: "functions/deadline-exceeded" });
    });
    vi.spyOn(console, "error").mockImplementation(() => {});
    await readArticle();
    expect(await screen.findByRole("heading", { name: "Could not reach the official record" })).toBeTruthy();
    expect(footer().textContent).toContain(BILL_ONLY);
    setOnLine(false);
    fireEvent.click(screen.getByRole("button", { name: "Retry" }));
    expect(await screen.findByRole("heading", { name: "You are offline" })).toBeTruthy();
    expect(footer().textContent).toContain(BILL_ONLY);
    expect(footer().textContent).not.toContain("Nothing has been sent.");
  });

  it("(d) offline result shown, then the network returns: the panel reads the same page again", async () => {
    setOnLine(false);
    lookupWrites(async () => hr1());
    await readArticle();
    expect(await screen.findByRole("heading", { name: "You are offline" })).toBeTruthy();
    expect(fb.lookupBill).not.toHaveBeenCalled();
    setOnLine(true);
    act(() => {
      window.dispatchEvent(new Event("online"));
    });
    expect(await screen.findByText(LOADING)).toBeTruthy();
    expect(await screen.findByRole("heading", { name: "H.R. 1" })).toBeTruthy();
    expect(readActivePage).toHaveBeenCalledTimes(1); // the same page, not whatever tab is open now
    expect(footer().textContent).toContain(BILL_ONLY);
  });

  it("a card summary written by the cloud after the read: the footer says so", async () => {
    lookupWrites(async () => ({ ...hr1(), summaryText: "Official summary text." }));
    vi.mocked(ai.cloudReason).mockReturnValue("no-model" as never);
    vi.mocked(ai.summarizeOfficialHybrid).mockImplementation((async () => {
      await hoisted.ledger.append({ task: "Summarize official text", where: "cloud", door: "public", sent: "Public bill summary text" });
      return { text: "A short cloud summary.", where: "cloud" };
    }) as never);
    (globalThis as { chrome: { storage: unknown } }).chrome.storage = { local: { get: async () => ({ cloudConsent: "always" }) } };
    await readArticle();
    expect(await screen.findByText("A short cloud summary.")).toBeTruthy();
    await vi.waitFor(() => expect(footer().textContent).toContain(`${BILL_ONLY} The public summary was sent to the cloud.`), { timeout: 5000 });
  });

  it("a failed ledger read after the search does not strand the panel on 'Looking for related bills'", async () => {
    vi.mocked(readActivePage).mockResolvedValue(NO_NUMBER_STORY);
    vi.mocked(ai.checkCandidates).mockResolvedValue([] as never);
    vi.mocked(ai.findIssues).mockResolvedValue({ topics: ["rent increase notice"], jurisdiction: "Wisconsin", lawmakers: [] } as never);
    vi.mocked(fb.searchRelated).mockResolvedValue([] as never);
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    await readArticle();
    const look = await screen.findByRole("button", { name: "Look for related bills" });
    vi.spyOn(hoisted.ledger, "mine").mockRejectedValueOnce(new Error("storage unavailable"));
    fireEvent.click(look);
    expect(await screen.findByRole("heading", { name: "No pending legislation found for this story" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Read this article" })).toBeTruthy();
    expect(error).toHaveBeenCalled();
  });

  it("a lookup another Sidebar page wrote to the shared store after the read began is not counted as sent from this page", async () => {
    const other = createLedger(hoisted.store);
    lookupWrites(async () => {
      await other.append({ task: "Fetch official record", where: "lookup", door: "none", sent: lookupSent("S. 5, 119th Congress", "Congress.gov") });
      return hr1();
    });
    await readArticle();
    expect(await screen.findByRole("heading", { name: "H.R. 1" })).toBeTruthy();
    expect(footer().textContent).toContain(BILL_ONLY);
    expect(footer().textContent).not.toContain("S. 5");
  });

  describe("a cloud summary still running when the view moves on", () => {
    const TWO_BILLS = { title: "House passes two bills", text: pad("The House passed H.R. 1 and H.R. 2 on Thursday after a long night of votes."), published: "2025-07-04T10:00:00Z" };
    let finish: () => void;
    beforeEach(() => {
      const ai2 = ai;
      vi.mocked(ai2.cloudReason).mockReturnValueOnce("no-model" as never).mockReturnValue(null as never);
      vi.mocked(ai2.summarizeOfficial).mockResolvedValue({ text: "Device summary.", where: "on-device" } as never);
      vi.mocked(ai2.summarizeOfficialHybrid).mockImplementation((() =>
        new Promise((resolve) => {
          finish = () => {
            void hoisted.ledger.append({ task: "Summarize official text", where: "cloud", door: "public", sent: "Public bill summary text" }).then(() => resolve({ text: "A short cloud summary.", where: "cloud" }));
          };
        })) as never);
      (globalThis as { chrome: { storage: unknown } }).chrome.storage = { local: { get: async () => ({ cloudConsent: "always" }) } };
      vi.spyOn(console, "error").mockImplementation(() => {});
    });
    const CLOUD = "The public summary was sent to the cloud.";

    it("Retry re-reads the same page: when the request settles the footer says it went to the cloud", async () => {
      lookupWrites(async () => hr1()); // replaced below: H.R. 2 fails so Retry exists
      vi.mocked(fb.lookupBill).mockImplementation(async (id: string) => {
        await hoisted.ledger.append({ task: "Fetch official record", where: "lookup", door: "none", sent: lookupSent(id.endsWith("1") ? "H.R. 1, 119th Congress" : "H.R. 2, 119th Congress", "Congress.gov") });
        if (!id.endsWith("1")) throw Object.assign(new Error("deadline exceeded"), { code: "functions/deadline-exceeded" });
        return { ...hr1(), summaryText: "Official summary text." };
      });
      vi.mocked(readActivePage).mockResolvedValue(TWO_BILLS);
      await readArticle();
      await vi.waitFor(() => expect(ai.summarizeOfficialHybrid).toHaveBeenCalled(), { timeout: 5000 });
      fireEvent.click(await screen.findByRole("button", { name: "Retry" }));
      expect(await screen.findByRole("heading", { name: "H.R. 1" })).toBeTruthy(); // the second read is on screen
      await act(async () => finish());
      await vi.waitFor(() => expect(footer().textContent).toContain(CLOUD), { timeout: 5000 });
    });

    it("the reader read a different page: the late summary does not touch that page's footer", async () => {
      lookupWrites(async () => ({ ...hr1(), summaryText: "Official summary text." }));
      await readArticle();
      await vi.waitFor(() => expect(ai.summarizeOfficialHybrid).toHaveBeenCalled(), { timeout: 5000 });
      vi.mocked(readActivePage).mockResolvedValue(NO_NUMBER_STORY);
      fireEvent.click(await screen.findByRole("button", { name: "Read this article" }));
      await screen.findByRole("button", { name: "Look for related bills" });
      await act(async () => finish());
      await new Promise((r) => setTimeout(r, 50));
      expect(footer().textContent).toContain("Nothing has been sent.");
      expect(footer().textContent).not.toContain(CLOUD);
    });
  });

  it("uses the mockup's content padding: 16 px top and bottom, 20 px sides", async () => {
    const { container } = render(<App />);
    await screen.findByRole("button", { name: "Read this article" });
    const main = container.querySelector("main")!;
    expect(main.className).toContain("px-5 py-4");
    expect(main.className).not.toMatch(/(^|\s)p-5(\s|$)/);
  });
});

describe("header, footer links and the Read button", () => {
  const SECONDARY_CLASSES = ["border-[#D0D5DD]", "bg-white", "text-[#101828]"];
  const isSecondary = (b: HTMLElement) => b.className.includes("button--secondary") && SECONDARY_CLASSES.every((c) => b.className.includes(c));

  it("before a read: the header holds no links; the footer has both links and the ledger; Read is the primary button", async () => {
    render(<App />);
    const read = await screen.findByRole("button", { name: "Read this article" });
    const header = screen.getByRole("banner");
    expect(within(header).queryByRole("button", { name: "Open my docket" })).toBeNull();
    expect(within(header).queryByRole("button", { name: "Open on the web" })).toBeNull();
    const foot = screen.getByRole("contentinfo");
    for (const name of ["Open my docket", "Open on the web", "View privacy ledger"]) {
      const b = within(foot).getByRole("button", { name });
      expect(b.className).toContain("min-h-11");
    }
    expect(read.className).toContain("button--primary");
    expect(isSecondary(read)).toBe(false);
    expect(read.className).not.toContain("w-full");
    expect(within(foot).getByRole("button", { name: "View privacy ledger" }).className).toContain("min-h-11");
  });

  it("after a finished one-bill read: the sentence, one ledger link, both links; Read turns secondary; docket opens its tab", async () => {
    lookupWrites(async () => hr1());
    await readArticle();
    expect(await screen.findByRole("heading", { name: "H.R. 1" })).toBeTruthy();
    const foot = screen.getByRole("contentinfo");
    expect(foot.textContent).toContain(BILL_ONLY);
    expect(screen.getAllByRole("button", { name: "View privacy ledger" })).toHaveLength(1);
    expect(within(foot).getByRole("button", { name: "Open on the web" })).toBeTruthy();
    const read = screen.getByRole("button", { name: "Read this article" });
    expect(isSecondary(read)).toBe(true);
    expect(read.className).not.toContain("button--primary");
    expect(read.className).not.toContain("w-full");
    expect(screen.getByRole("button", { name: "View privacy ledger" }).className).not.toContain("min-h-11");
    fireEvent.click(within(foot).getByRole("button", { name: "Open my docket" }));
    expect(chrome.tabs.create).toHaveBeenCalledWith({ url: "docket.html" });
  });

  it("a read that ends in 'No pending legislation found': Read stays the filled button", async () => {
    vi.mocked(readActivePage).mockResolvedValue(NO_NUMBER_STORY);
    vi.mocked(ai.checkCandidates).mockResolvedValue([] as never);
    vi.mocked(ai.findIssues).mockResolvedValue({ topics: [], jurisdiction: null, lawmakers: [] } as never);
    render(<App />);
    fireEvent.click(await screen.findByRole("button", { name: "Read this article" }));
    fireEvent.click(await screen.findByRole("button", { name: "Look for related bills" }));
    await screen.findByRole("heading", { name: "No pending legislation found for this story" });
    expect(screen.getByRole("button", { name: "Read this article" }).className).toContain("button--primary");
  });
});
