// @vitest-environment jsdom
// Renders the real App. Mocks sit at module boundaries only (Firebase, the on-device model, reading the tab,
// the docket store); sentSummary, runPipeline, findRelated, Results and PanelFooter are the real ones.
import { act, cleanup, configure, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { createLedger, fromCongressGov, lookupSent, memoryStore, searchSent, type BillRecord } from "@sidebar/core";
import { fixture } from "../../../packages/core/test/load";

// A slow CI runner can exceed the 1000 ms default of findBy*/waitFor. Vitest isolates each file (default), so this does not leak.
configure({ asyncUtilTimeout: 5000 });

const hoisted = vi.hoisted(() => ({ ledger: null as unknown as ReturnType<typeof createLedger>, store: null as unknown as ReturnType<typeof memoryStore> }));

vi.mock("@sidebar/ai", () => ({
  checkCandidates: vi.fn(), checkTitleFits: vi.fn(), findIssues: vi.fn(), getModelStatus: vi.fn(), judgeRelatedMany: vi.fn(),
  prepareModel: vi.fn(), warmUp: vi.fn(), cloudReason: vi.fn(), summarizeOfficial: vi.fn(), summarizeOfficialHybrid: vi.fn(),
  approveCloudStep: vi.fn(), cloudReader: vi.fn(), finishCloudStep: vi.fn(),
  OnDeviceUnavailableError: class extends Error {},
  CloudNotApprovedError: class extends Error {},
  TooLongError: class extends Error {},
}));
vi.mock("../src/firebase", () => ({
  db: {},
  ensureSignedIn: vi.fn(async () => "uid-1"),
  get ledger() {
    return hoisted.ledger;
  },
  lookupBill: vi.fn(), openOnTheWeb: vi.fn(), searchRelated: vi.fn(), startFirebase: vi.fn(async () => {}), createWatch: vi.fn(),
}));
vi.mock("../src/panel/readPage", () => ({ readActivePage: vi.fn(), activeTabUrl: vi.fn() }));
vi.mock("@sidebar/ui", async (importOriginal) => ({ ...(await importOriginal<typeof import("@sidebar/ui")>()), listDocket: vi.fn(async () => []) }));

const ai = await import("@sidebar/ai");
const fb = await import("../src/firebase");
const { activeTabUrl, readActivePage } = await import("../src/panel/readPage");
const { App } = await import("../src/panel/App");

const NOW = new Date("2025-07-10T12:00:00Z");
const hr1 = (): BillRecord => ({
  ...fromCongressGov(fixture("congress-hr1.json"), fixture("congress-hr1-actions.json"), fixture("congress-hr1-summaries.json"), fixture("congress-hr1-cosponsors.json"), NOW, fixture("congress-hr1-titles.json")),
  summaryText: null,
});
const pad = (s: string) => `${s} ${"The story continues with more reporting on the debate in Washington. ".repeat(4)}`;
const BILL_STORY = { title: "House passes budget bill", text: pad("The House passed H.R. 1 on Thursday after a long night of votes."), published: "2025-07-04T10:00:00Z", url: "https://news.example.com/house-budget" };
const NO_NUMBER_STORY = { title: "Renters face new notice rules", text: pad("Landlords in Wisconsin must now give more notice before a rent increase, renters said."), url: "https://news.example.com/renters#top" };
// A second article at another URL, for the "different page" cases.
const OTHER_STORY = { title: "Senate takes up farm bill", text: pad("The Senate took up S. 5 on Friday after a short debate."), url: "https://news.example.com/senate-farm" };
// Like the real readActivePage: a NEW object on every call (same content, same url), so code that tells articles apart by
// object identity goes red here. Always with a URL: the real one hands over no page without it (readPage.test.ts).
// activeTabUrl: the URL of the tab in front, read without reading the page (the real one asks chrome.tabs).
const tabShows = (story: { title: string; text: string; url: string }) => {
  vi.mocked(activeTabUrl).mockImplementation(async () => story.url);
  return vi.mocked(readActivePage).mockImplementation(async () => ({ ...story }));
};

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
  tabShows(BILL_STORY);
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
    tabShows(NO_NUMBER_STORY);
    vi.mocked(ai.checkCandidates).mockResolvedValue([] as never);
    vi.mocked(ai.findIssues).mockResolvedValue({ topics: ["rent increase notice"], billTerms: [], jurisdiction: "Wisconsin", lawmakers: [] } as never);
    const held: ((v: never[]) => void)[] = []; // one search per place (Wisconsin and Congress), each held open
    const finish = (v: never[]) => held.forEach((resolve) => resolve(v));
    vi.mocked(fb.searchRelated).mockImplementation(async (input) => {
      await hoisted.ledger.append({ task: "Search for related bills", where: "lookup", door: "none", sent: searchSent(input.keywords, input.memberIds, "Open States") });
      return new Promise((resolve) => held.push(resolve));
    });
    await readArticle();
    const look = await screen.findByRole("button", { name: "Look for related bills" });
    expect(footer().textContent).toContain("Nothing has been sent.");
    fireEvent.click(look);
    expect(await screen.findByText("Looking for related bills… searching Wisconsin and Congress.")).toBeTruthy();
    await vi.waitFor(() => expect(held).toHaveLength(2));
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
    expect(screen.getByText(/did not respond\. Your article was not sent anywhere\.$/)).toBeTruthy(); // a device-only page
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
    // Not asserted: the loading line in between. With instant fakes it can come and go before the test looks.
    expect(await screen.findByRole("heading", { name: "H.R. 1" })).toBeTruthy();
    expect(fb.lookupBill).toHaveBeenCalledTimes(1); // the read ran again once the network was back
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

  it("a device-only related search that fails still says the article was not sent anywhere", async () => {
    tabShows(NO_NUMBER_STORY);
    vi.mocked(ai.checkCandidates).mockResolvedValue([] as never);
    vi.mocked(ai.findIssues).mockResolvedValue({ topics: ["rent increase notice"], billTerms: [], jurisdiction: "Wisconsin", lawmakers: [] } as never);
    vi.mocked(fb.searchRelated).mockRejectedValue(new Error("server down"));
    vi.spyOn(console, "error").mockImplementation(() => {});
    await readArticle();
    fireEvent.click(await screen.findByRole("button", { name: "Look for related bills" }));
    expect(await screen.findByRole("heading", { name: "Could not search the official records" })).toBeTruthy();
    expect(screen.getByText("This story does not cite a bill number, and the search for related bills did not finish. Your article was not sent anywhere.")).toBeTruthy();
  });

  it("a failed ledger read after the search does not strand the panel on 'Looking for related bills'", async () => {
    tabShows(NO_NUMBER_STORY);
    vi.mocked(ai.checkCandidates).mockResolvedValue([] as never);
    vi.mocked(ai.findIssues).mockResolvedValue({ topics: ["rent increase notice"], billTerms: [], jurisdiction: "Wisconsin", lawmakers: [] } as never);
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
    const TWO_BILLS = { title: "House passes two bills", text: pad("The House passed H.R. 1 and H.R. 2 on Thursday after a long night of votes."), published: "2025-07-04T10:00:00Z", url: "https://news.example.com/two-bills" };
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
      tabShows(TWO_BILLS);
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
      tabShows(NO_NUMBER_STORY);
      fireEvent.click(await screen.findByRole("button", { name: "Read this article" }));
      await screen.findByRole("button", { name: "Look for related bills" });
      await act(async () => finish());
      await new Promise((r) => setTimeout(r, 50));
      expect(footer().textContent).toContain("Nothing has been sent.");
      expect(footer().textContent).not.toContain(CLOUD);
      // The late summary merged into ITS article's rows: reading that article again shows it.
      tabShows(BILL_STORY);
      fireEvent.click(screen.getByRole("button", { name: "Read this article" }));
      expect(await screen.findByRole("heading", { name: "H.R. 1" })).toBeTruthy();
      await vi.waitFor(() => expect(footer().textContent).toContain(`${BILL_ONLY} ${CLOUD}`));
    });

    it("5: the summary's row is written while another article is being read, and that read records first: the summary's own article still gains the sentence", async () => {
      let writeRow: () => Promise<unknown> = async () => {};
      let settle: () => void = () => {};
      vi.mocked(ai.summarizeOfficialHybrid).mockImplementation((() =>
        new Promise((resolve) => {
          writeRow = () => hoisted.ledger.append({ task: "Summarize official text", where: "cloud", door: "public", sent: "Public bill summary text" });
          settle = () => resolve({ text: "A short cloud summary.", where: "cloud" });
        })) as never);
      lookupWrites(async () => ({ ...hr1(), summaryText: "Official summary text." }));
      await readArticle();
      await vi.waitFor(() => expect(ai.summarizeOfficialHybrid).toHaveBeenCalled(), { timeout: 5000 });
      // Article B is being read when A's summary row is written. B's read records its rows first; only then does A's summary settle.
      tabShows(NO_NUMBER_STORY);
      let release: () => void = () => {};
      vi.mocked(fb.startFirebase).mockImplementationOnce(() => new Promise<void>((resolve) => (release = resolve)));
      fireEvent.click(await screen.findByRole("button", { name: "Read this article" }));
      await screen.findByText(LOADING);
      await act(async () => {
        await writeRow();
        release();
      });
      await screen.findByRole("button", { name: "Look for related bills" });
      await act(async () => settle());
      await new Promise((r) => setTimeout(r, 50));
      tabShows(BILL_STORY);
      fireEvent.click(screen.getByRole("button", { name: "Read this article" }));
      expect(await screen.findByRole("heading", { name: "H.R. 1" })).toBeTruthy();
      await vi.waitFor(() => expect(footer().textContent).toContain(`${BILL_ONLY} ${CLOUD}`));
    });
  });

  it("a different URL starts its own rows, and reading the first article again does not count the second one's lookup", async () => {
    vi.mocked(fb.lookupBill).mockImplementation(async (id: string) => {
      await hoisted.ledger.append({ task: "Fetch official record", where: "lookup", door: "none", sent: lookupSent(id.includes("-s-") ? "S. 5, 119th Congress" : "H.R. 1, 119th Congress", "Congress.gov") });
      return hr1();
    });
    await readArticle();
    expect(await screen.findByRole("heading", { name: "H.R. 1" })).toBeTruthy();
    expect(footer().textContent).toContain(BILL_ONLY);
    tabShows(OTHER_STORY);
    fireEvent.click(screen.getByRole("button", { name: "Read this article" }));
    await vi.waitFor(() => expect(fb.lookupBill).toHaveBeenLastCalledWith(expect.stringContaining("-s-")));
    await vi.waitFor(() => expect(footer().textContent).toContain(BILL_ONLY)); // one number: S. 5 only
    tabShows(BILL_STORY);
    fireEvent.click(screen.getByRole("button", { name: "Read this article" }));
    await vi.waitFor(() => expect(fb.lookupBill).toHaveBeenCalledTimes(3));
    await vi.waitFor(() => expect(footer().textContent).toContain(BILL_ONLY));
    expect(footer().textContent).not.toContain("2 bill numbers");
  });

  it("uses the mockup's content padding: 16 px top and bottom, 20 px sides", async () => {
    const { container } = render(<App />);
    await screen.findByRole("button", { name: "Read this article" });
    const main = container.querySelector("main")!;
    expect(main.className).toContain("px-5 py-4");
    expect(main.className).not.toMatch(/(^|\s)p-5(\s|$)/);
  });
});

// ---- Fix 4: the invariant. For the article on screen, nothing shown may claim less than this panel sent for it. ----
describe("Fix 4: every piece of work for an article records what it sent; when the panel cannot be sure it makes no claim", () => {
  const claims = () => screen.getByRole("contentinfo").textContent!;
  const KEYWORDS = "Sent from this page: topic keywords only (rent increase notice). Article text sent: none.";
  // The on-device model went away in the middle of the work (packages/ai guard.ts). The mocked class carries no status of its own.
  const modelGone = () => Object.assign(new ai.OnDeviceUnavailableError("downloading"), { status: "downloading" });
  // The panel is back on the no-model card; the status poll (every 3 s while downloading) then finds the model again.
  const modelReturns = async () => {
    await screen.findByRole("heading", { name: /The on-device model is downloading/ });
    await act(async () => {
      vi.advanceTimersByTime(3100);
    });
    return screen.findByRole("button", { name: "Read this article" });
  };
  const searchSendsWords = () =>
    vi.mocked(fb.searchRelated).mockImplementation(async (input) => {
      await hoisted.ledger.append({ task: "Search for related bills", where: "lookup", door: "none", sent: searchSent(input.keywords, input.memberIds, "Open States") });
      return [{ billId: "wi-2025-ab-100", title: "Rent increase notice for tenants", sponsorId: null, matched: ["rent increase notice"] }];
    });
  beforeEach(() => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    vi.mocked(ai.findIssues).mockResolvedValue({ topics: ["rent increase notice"], billTerms: [], jurisdiction: "Wisconsin", lawmakers: [] } as never);
  });

  it("1: a device read that fails after the bill number was sent: the failed view's footer names the bill number", async () => {
    lookupWrites(async () => hr1());
    vi.mocked(ai.checkTitleFits).mockRejectedValue(new Error("the model stopped answering") as never);
    await readArticle();
    expect(await screen.findByRole("heading", { name: "Sidebar could not read this page" })).toBeTruthy();
    expect(fb.lookupBill).toHaveBeenCalledTimes(1);
    expect(claims()).toContain(BILL_ONLY);
    expect(claims()).not.toContain("Nothing has been sent.");
  });

  it("an outcome is never drawn ahead of its rows, even when the ledger takes real time to read (as chrome.storage does)", async () => {
    const store = hoisted.store;
    hoisted.ledger = createLedger({ read: () => new Promise((resolve) => setTimeout(() => void store.read().then(resolve), 10)), write: store.write });
    lookupWrites(async () => hr1());
    const seen: string[] = [];
    await readArticle();
    // Every state of the footer from the moment the result is on screen.
    const watch = new MutationObserver(() => {
      if (screen.queryByRole("heading", { name: "H.R. 1" })) seen.push(claims());
    });
    watch.observe(document.body, { childList: true, subtree: true, characterData: true });
    expect(await screen.findByRole("heading", { name: "H.R. 1" })).toBeTruthy();
    expect(claims()).toContain(BILL_ONLY);
    await new Promise((r) => setTimeout(r, 50));
    watch.disconnect();
    expect(seen.length).toBeGreaterThan(0);
    expect(seen.filter((text) => !text.includes(BILL_ONLY))).toEqual([]);
  });

  it("1: a device read whose ledger cannot be read after the bill number was sent: no claim", async () => {
    lookupWrites(async () => hr1());
    vi.spyOn(hoisted.ledger, "mine").mockRejectedValue(new Error("storage unavailable"));
    await readArticle();
    await vi.waitFor(() => expect(fb.lookupBill).toHaveBeenCalledTimes(1));
    await vi.waitFor(() => expect(screen.queryByText(LOADING)).toBeNull());
    expect(claims()).not.toContain("Nothing has been sent.");
    expect(claims()).not.toContain("Sent from this page");
    // What the read found is still shown; only the claim is withheld. The card does not say the article went nowhere either.
    expect(screen.getByRole("heading", { name: "H.R. 1" })).toBeTruthy();
    expect(within(screen.getByRole("contentinfo")).getByRole("button", { name: "View privacy ledger" })).toBeTruthy();
  });

  it("1: a device read that loses the model after the bill number was sent: a later read of the same page still names it", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    try {
      lookupWrites(async () => hr1());
      vi.mocked(ai.checkTitleFits).mockRejectedValueOnce(modelGone() as never);
      await readArticle();
      const read = await modelReturns();
      expect(fb.lookupBill).toHaveBeenCalledTimes(1);
      setOnLine(false); // this read sends nothing, so the footer can only repeat what the first one sent
      fireEvent.click(read);
      expect(await screen.findByRole("heading", { name: "You are offline" })).toBeTruthy();
      expect(fb.lookupBill).toHaveBeenCalledTimes(1);
      expect(claims()).toContain(BILL_ONLY);
      expect(claims()).not.toContain("Nothing has been sent.");
    } finally {
      vi.useRealTimers();
    }
  });

  it("2: a device related search that loses the model after the search words were sent: a later read of the same page still names them", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    try {
      tabShows(NO_NUMBER_STORY);
      searchSendsWords();
      vi.mocked(ai.judgeRelatedMany).mockRejectedValueOnce(modelGone() as never);
      await readArticle();
      fireEvent.click(await screen.findByRole("button", { name: "Look for related bills" }));
      fireEvent.click(await modelReturns());
      expect(fb.searchRelated).toHaveBeenCalledTimes(2); // Wisconsin and Congress, once each
      expect(await screen.findByRole("button", { name: "Look for related bills" })).toBeTruthy();
      expect(claims()).toContain(KEYWORDS);
      expect(claims()).not.toContain("Nothing has been sent.");
    } finally {
      vi.useRealTimers();
    }
  });

  it("3: a device related search whose ledger cannot be read after the search words were sent: no claim, and the next readable ledger brings them back", async () => {
    tabShows(NO_NUMBER_STORY);
    searchSendsWords();
    vi.mocked(ai.judgeRelatedMany).mockImplementation((async ({ titles }: { titles: string[] }) => titles.map(() => ({ judgment: "different", votes: { agree: 2, asked: 2 } }))) as never);
    await readArticle();
    const look = await screen.findByRole("button", { name: "Look for related bills" });
    expect(claims()).toContain("Nothing has been sent."); // true so far
    vi.spyOn(hoisted.ledger, "mine").mockRejectedValueOnce(new Error("storage unavailable"));
    fireEvent.click(look);
    expect(await screen.findByRole("heading", { name: "No pending legislation found for this story" })).toBeTruthy();
    expect(fb.searchRelated).toHaveBeenCalledTimes(2); // Wisconsin and Congress, once each
    expect(claims()).not.toContain("Nothing has been sent.");
    expect(claims()).not.toContain("Sent from this page");
    // The ledger can be read again: a read of the same page that sends nothing shows the search words the unread ledger held.
    fireEvent.click(screen.getByRole("button", { name: "Read this article" }));
    expect(await screen.findByRole("button", { name: "Look for related bills" })).toBeTruthy();
    expect(claims()).toContain(KEYWORDS);
  });

  it("the no-number prompt says 'Nothing has left your device.' only while that is true of this article", async () => {
    const NOTHING_LEFT = "Sidebar read this story on your device and found no bill cited by number. Nothing has left your device.";
    tabShows(NO_NUMBER_STORY);
    searchSendsWords();
    vi.mocked(ai.judgeRelatedMany).mockImplementation((async ({ titles }: { titles: string[] }) => titles.map(() => ({ judgment: "different", votes: { agree: 2, asked: 2 } }))) as never);
    await readArticle();
    const look = await screen.findByRole("button", { name: "Look for related bills" });
    expect(screen.getByText(NOTHING_LEFT)).toBeTruthy();
    fireEvent.click(look);
    expect(await screen.findByRole("heading", { name: "No pending legislation found for this story" })).toBeTruthy();
    // The same page read again: the search words left the device a moment ago, and the footer says so.
    fireEvent.click(screen.getByRole("button", { name: "Read this article" }));
    expect(await screen.findByRole("button", { name: "Look for related bills" })).toBeTruthy();
    expect(claims()).toContain(KEYWORDS);
    expect(screen.queryByText(/Nothing has left your device/)).toBeNull();
    expect(screen.getByText("Sidebar read this story on your device and found no bill cited by number. The privacy ledger shows what was sent.")).toBeTruthy();
    // Another article has sent nothing: its prompt keeps the sentence.
    tabShows({ ...NO_NUMBER_STORY, url: "https://news.example.com/another-renters-story" });
    fireEvent.click(screen.getByRole("button", { name: "Read this article" }));
    expect(await screen.findByText(NOTHING_LEFT)).toBeTruthy();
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

  it("a read that ends with nothing searched: Read stays the filled button", async () => {
    tabShows(NO_NUMBER_STORY);
    vi.mocked(ai.checkCandidates).mockResolvedValue([] as never);
    vi.mocked(ai.findIssues).mockResolvedValue({ topics: [], billTerms: [], jurisdiction: null, lawmakers: [] } as never);
    render(<App />);
    fireEvent.click(await screen.findByRole("button", { name: "Read this article" }));
    fireEvent.click(await screen.findByRole("button", { name: "Look for related bills" }));
    await screen.findByRole("heading", { name: "No topic found to search for" });
    expect(screen.getByText("Sidebar could not pick out a policy topic to search for in this story, so it searched no official records.")).toBeTruthy();
    expect(fb.searchRelated).not.toHaveBeenCalled();
    expect(footer().textContent).toContain("Nothing has been sent.");
    expect(screen.getByRole("button", { name: "Read this article" }).className).toContain("button--primary");
  });
});

// ---- Related bills: where Sidebar searches (decision 022) and what the loading line says (Task 4) ----
describe("related bills: the places to search and the loading line", () => {
  const box = (name: string) => screen.getByRole("checkbox", { name }) as HTMLInputElement;
  const places = () => vi.mocked(fb.searchRelated).mock.calls.map(([input]) => input.jurisdiction);
  const NONE = "No pending legislation found for this story";
  // The real searchRelated writes one row per call: a two-place search writes two rows with the same words.
  const searchWrites = (answer: (place: "wi" | "us") => Promise<never[]> = async () => []) =>
    vi.mocked(fb.searchRelated).mockImplementation(async (input) => {
      await hoisted.ledger.append({ task: "Search for related bills", where: "lookup", door: "none", sent: searchSent(input.keywords, input.memberIds, input.jurisdiction === "wi" ? "Open States" : "Congress.gov") });
      return answer(input.jurisdiction);
    });
  beforeEach(() => {
    tabShows(NO_NUMBER_STORY);
    vi.mocked(ai.checkCandidates).mockResolvedValue([] as never);
    vi.mocked(ai.findIssues).mockResolvedValue({ topics: ["rent increase notice"], billTerms: [], jurisdiction: "Wisconsin", lawmakers: [] } as never);
    vi.spyOn(console, "error").mockImplementation(() => {});
  });

  it("both places are searched by default", async () => {
    searchWrites();
    await readArticle();
    fireEvent.click(await screen.findByRole("button", { name: "Look for related bills" }));
    expect(await screen.findByRole("heading", { name: NONE })).toBeTruthy();
    expect(places()).toEqual(["wi", "us"]);
    expect(screen.getByText('Sidebar found the topic "rent increase notice" but no bill in Wisconsin or Congress matches it yet.')).toBeTruthy();
  });

  it("only the ticked place is searched", async () => {
    searchWrites();
    await readArticle();
    await screen.findByRole("button", { name: "Look for related bills" });
    fireEvent.click(box("Congress"));
    fireEvent.click(screen.getByRole("button", { name: "Look for related bills" }));
    expect(await screen.findByRole("heading", { name: NONE })).toBeTruthy();
    expect(places()).toEqual(["wi"]);
    expect(screen.getByText('Sidebar found the topic "rent increase notice" but no bill in Wisconsin matches it yet.')).toBeTruthy();
  });

  it("Retry after a failed search uses the same places", async () => {
    vi.mocked(fb.searchRelated).mockRejectedValueOnce(new Error("server down"));
    await readArticle();
    await screen.findByRole("button", { name: "Look for related bills" });
    fireEvent.click(box("Wisconsin Legislature"));
    fireEvent.click(screen.getByRole("button", { name: "Look for related bills" }));
    expect(await screen.findByRole("heading", { name: "Could not search the official records" })).toBeTruthy();
    searchWrites();
    fireEvent.click(screen.getByRole("button", { name: "Retry" }));
    expect(await screen.findByRole("heading", { name: NONE })).toBeTruthy();
    expect(places()).toEqual(["us", "us"]);
    expect(screen.getByText('Sidebar found the topic "rent increase notice" but no bill in Congress matches it yet.')).toBeTruthy();
  });

  it("one place cannot be reached and the other finds nothing: the search is not complete, and Retry searches both again", async () => {
    searchWrites(async (place) => {
      if (place === "us") throw new Error("Congress.gov down");
      return [];
    });
    await readArticle();
    fireEvent.click(await screen.findByRole("button", { name: "Look for related bills" }));
    expect(await screen.findByRole("heading", { name: "Could not search the official records" })).toBeTruthy();
    expect(screen.getByText("Sidebar searched Wisconsin but could not reach the records for Congress, so the search is not complete. Your article was not sent anywhere.")).toBeTruthy();
    // One filled button on the screen: Retry. Read this article is the secondary one.
    expect(screen.getByRole("button", { name: "Read this article" }).className).not.toContain("button--primary");
    searchWrites();
    fireEvent.click(screen.getByRole("button", { name: "Retry" }));
    expect(await screen.findByRole("heading", { name: NONE })).toBeTruthy();
    expect(places()).toEqual(["wi", "us", "wi", "us"]);
  });

  it("reading the article again shows both boxes ticked", async () => {
    searchWrites();
    await readArticle();
    await screen.findByRole("button", { name: "Look for related bills" });
    fireEvent.click(box("Congress"));
    fireEvent.click(screen.getByRole("button", { name: "Look for related bills" }));
    expect(await screen.findByRole("heading", { name: NONE })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Read this article" }));
    await screen.findByRole("button", { name: "Look for related bills" });
    expect(box("Wisconsin Legislature").checked).toBe(true);
    expect(box("Congress").checked).toBe(true);
  });

  it("after a two-place search the footer lists each search phrase once (two search rows, the same words)", async () => {
    searchWrites();
    await readArticle();
    fireEvent.click(await screen.findByRole("button", { name: "Look for related bills" }));
    expect(await screen.findByRole("heading", { name: NONE })).toBeTruthy();
    expect((await hoisted.ledger.mine()).filter((r) => r.task === "Search for related bills")).toHaveLength(2);
    const text = footer().textContent!;
    expect(text).toContain("Sent from this page: topic keywords only (rent increase notice). Article text sent: none.");
    expect(text.split("rent increase notice")).toHaveLength(2); // the phrase appears exactly once
  });

  it("a story naming a matched member of Congress: the footer lists each phrase once and the one lawmaker ID", async () => {
    vi.mocked(ai.findIssues).mockResolvedValue({ topics: ["rent increase notice"], billTerms: [], jurisdiction: "US", lawmakers: [{ name: "Sen. Amy Klobuchar" }] } as never);
    searchWrites();
    await readArticle();
    fireEvent.click(await screen.findByRole("button", { name: "Look for related bills" }));
    expect(await screen.findByRole("heading", { name: NONE })).toBeTruthy();
    const ids = vi.mocked(fb.searchRelated).mock.calls.map(([i]) => [i.jurisdiction, i.memberIds]);
    expect(ids).toEqual([["wi", []], ["us", ["K000367"]]]);
    const text = footer().textContent!;
    expect(text).toContain("Sent from this page: topic keywords (rent increase notice) and 1 lawmaker ID. Article text sent: none.");
    expect(text.split("rent increase notice")).toHaveLength(2);
  });

  it("the three loading lines appear in order as the stages advance", async () => {
    // Each step is held open by hand, and each line is checked while its step is held.
    let issuesDone: (v: unknown) => void = () => {};
    vi.mocked(ai.findIssues).mockImplementation((() => new Promise((resolve) => (issuesDone = resolve))) as never);
    const searches: ((v: unknown) => void)[] = [];
    vi.mocked(fb.searchRelated).mockImplementation((() => new Promise((resolve) => searches.push(resolve))) as never);
    const judges: ((v: unknown) => void)[] = [];
    vi.mocked(ai.judgeRelatedMany).mockImplementation((({ titles }: { titles: string[] }) =>
      new Promise((resolve) => judges.push(() => resolve(titles.map(() => ({ judgment: "same policy", votes: { agree: 2, asked: 2 } })))))) as never);
    const line = () => screen.getByRole("status").textContent;
    await readArticle();
    fireEvent.click(await screen.findByRole("button", { name: "Look for related bills" }));
    expect(line()).toBe("Looking for related bills… finding this story's topic."); // from the click, before the model answers
    await act(async () => issuesDone({ topics: ["rent increase notice"], billTerms: [], jurisdiction: "Wisconsin", lawmakers: [] }));
    await vi.waitFor(() => expect(searches).toHaveLength(2));
    expect(line()).toBe("Looking for related bills… searching Wisconsin and Congress.");
    await act(async () => {
      searches[0]!([{ billId: "wi-2025-ab-100", title: "Rent increase notice for tenants", sponsorId: null, matched: ["rent increase notice"] }]);
      searches[1]!([{ billId: "us-119-hr-5408", title: "Renter notice protections", sponsorId: null, matched: ["rent increase notice"] }]);
    });
    await vi.waitFor(() => expect(judges).toHaveLength(1));
    expect(line()).toBe("Looking for related bills… checking 2 official bills against the story.");
    await act(async () => judges[0]!(undefined));
    await vi.waitFor(() => expect(judges).toHaveLength(2));
    expect(line()).toBe("Looking for related bills… checking 2 official bills against the story.");
    await act(async () => judges[1]!(undefined));
    const section = await screen.findByRole("region", { name: "Related bills" });
    expect(within(section).getByText(/Sidebar checked 2 official bills from Wisconsin and Congress on your device\. Showing 2 that share/)).toBeTruthy();
    expect(screen.queryByRole("status")).toBeNull();
  });

  it("one place ticked: the searching line names only that place", async () => {
    const searches: ((v: unknown) => void)[] = [];
    vi.mocked(fb.searchRelated).mockImplementation((() => new Promise((resolve) => searches.push(resolve))) as never);
    await readArticle();
    await screen.findByRole("button", { name: "Look for related bills" });
    fireEvent.click(box("Wisconsin Legislature"));
    fireEvent.click(screen.getByRole("button", { name: "Look for related bills" }));
    await vi.waitFor(() => expect(searches).toHaveLength(1));
    expect(screen.getByRole("status").textContent).toBe("Looking for related bills… searching Congress.");
    await act(async () => searches[0]!([]));
    expect(await screen.findByRole("heading", { name: NONE })).toBeTruthy();
  });

  it("bills from one place while the other could not be reached: the line under the intro names both", async () => {
    searchWrites(async (place) => {
      if (place === "wi") throw new Error("Open States down");
      return [{ billId: "us-119-hr-5408", title: "Renter notice protections", sponsorId: null, matched: ["rent increase notice"] }] as never[];
    });
    vi.mocked(ai.judgeRelatedMany).mockImplementation((async ({ titles }: { titles: string[] }) => titles.map(() => ({ judgment: "same policy", votes: { agree: 2, asked: 2 } }))) as never);
    await readArticle();
    fireEvent.click(await screen.findByRole("button", { name: "Look for related bills" }));
    const section = await screen.findByRole("region", { name: "Related bills" });
    expect(within(section).getByText(/Sidebar checked 1 official bill from Congress on your device\./)).toBeTruthy();
    expect(within(section).getByText("Sidebar could not reach the records for Wisconsin, so this shows Congress only.")).toBeTruthy();
    // Both attempts sent the search words, and the footer says so.
    expect(footer().textContent).toContain("Sent from this page: topic keywords only (rent increase notice). Article text sent: none.");
  });
});

// ---- No on-device model: the cloud read, the related step and the AI mode switch (Task 7, decisions 015, 020) ----
describe("no on-device model: cloud reading behind per-step consent", () => {
  const CLOUD_LOADING = "Reading this article with the cloud model…";
  const READ_CONSENT = "Use the cloud for this article?";
  const RELATED_CONSENT = "Use the cloud to look for related bills?";
  const CANNOT_RUN = "This computer cannot run the on-device model";
  const CLOUD_FOOTER = "Sent from this page: the bill number. Article text sent: yes, to the cloud with your approval.";
  const APPROVED = "Article text sent: yes, to the cloud with your approval.";
  const consentCard = (name = READ_CONSENT) => screen.queryByRole("region", { name });

  type Listener = (changes: Record<string, unknown>, area: string) => void;
  let store: Record<string, unknown>;
  let listeners: Listener[];
  let calls: { method: string; approval: string }[];
  let approvals: { id: string; step: string }[];
  // Throws inside the fake cloud reader to simulate a call failing part-way (after earlier calls wrote their rows).
  let failOn: string | null;
  // Fails the call before the door could write its ledger row (a failed ledger write leaves no row).
  let silentFailOn: string | null;
  // The topics the fake cloud model finds (none: nothing to search).
  let cloudTopics: string[];
  let finished: Set<string>;
  let candidateInputs: { items: { raw: string; snippet: string }[]; headline?: string }[];
  // The real door's allowances (packages/ai/src/consented.ts): anything else is refused.
  const ALLOW: Record<string, Record<string, number>> = { read: { checkCandidates: 1, checkTitleFits: 2 }, related: { findIssues: 1, judgeRelatedMany: 2 } };
  // Holds the next read (after Send) at its first step, so the loading line can be observed.
  const holdRead = () => {
    let release: () => void = () => {};
    vi.mocked(fb.startFirebase).mockImplementationOnce(() => new Promise<void>((resolve) => (release = resolve)));
    return () => release();
  };

  const setStored = async (values: Record<string, unknown>) => {
    await act(async () => {
      await chrome.storage.local.set(values);
    });
  };

  beforeEach(() => {
    store = {};
    listeners = [];
    calls = [];
    approvals = [];
    failOn = null;
    silentFailOn = null;
    cloudTopics = ["rent increase notice"];
    finished = new Set();
    candidateInputs = [];
    (globalThis as Record<string, unknown>).chrome = {
      tabs: { create: vi.fn() },
      runtime: { getURL: (p: string) => p },
      storage: {
        local: {
          get: async (key: string) => ({ [key]: store[key] }),
          set: async (values: Record<string, unknown>) => {
            store = { ...store, ...values };
            const changes = Object.fromEntries(Object.entries(values).map(([k, v]) => [k, { newValue: v }]));
            for (const l of listeners) l(changes, "local");
          },
        },
        onChanged: { addListener: (l: Listener) => listeners.push(l), removeListener: (l: Listener) => (listeners = listeners.filter((x) => x !== l)) },
      },
    };
    vi.mocked(ai.getModelStatus).mockResolvedValue("unavailable" as never);
    vi.mocked(ai.approveCloudStep).mockImplementation(((step: "read" | "related") => {
      const approval = Object.freeze({ id: `approval-${approvals.length + 1}`, step });
      approvals.push(approval);
      return approval;
    }) as never);
    vi.mocked(ai.finishCloudStep).mockImplementation(((approval: { id: string }) => void finished.add(approval.id)) as never);
    // A fake cloud Reader that behaves like the real door: refused after finishCloudStep, past its step's allowance, or when
    // the stored AI mode is On-device only. Each call records itself and writes the real-shaped ledger row the door writes.
    const used = new Map<string, Record<string, number>>();
    vi.mocked(ai.cloudReader).mockImplementation(((approval: { id: string; step: string }) => {
      const call = async (method: string) => {
        calls.push({ method, approval: approval.id });
        const mine = used.get(approval.id) ?? {};
        const n = (mine[method] ?? 0) + 1;
        if (finished.has(approval.id) || n > (ALLOW[approval.step]?.[method] ?? 0)) throw new ai.CloudNotApprovedError();
        used.set(approval.id, { ...mine, [method]: n });
        if (store.aiMode === "device-only") throw new ai.CloudNotApprovedError();
        if (silentFailOn === method) throw new Error("model error, and the ledger write failed");
        await hoisted.ledger.append({ task: `Cloud ${method}`, where: "cloud", door: "private", group: approval.id, sent: "Part of the approved cloud step." });
        if (failOn === method) throw new Error("model error");
      };
      return {
        checkCandidates: async (input: { items: { raw: string; snippet: string }[]; headline?: string }) => (candidateInputs.push(input), await call("checkCandidates"), input.items.map(() => ({ isBill: true, jurisdiction: "US" }))),
        checkTitleFits: async (items: unknown[]) => (await call("checkTitleFits"), items.map(() => ({ fit: "fits", votes: { agree: 2, asked: 2 } }))),
        findIssues: async () => (await call("findIssues"), { topics: cloudTopics, billTerms: [], jurisdiction: "Wisconsin", lawmakers: [] }),
        judgeRelatedMany: async ({ titles }: { titles: string[] }) => (await call("judgeRelatedMany"), titles.map(() => ({ judgment: "same policy", votes: { agree: 2, asked: 2 } }))),
      };
    }) as never);
    lookupWrites(async () => hr1());
  });

  async function openCloud(button = "Continue with cloud") {
    render(<App />);
    fireEvent.click(await screen.findByRole("button", { name: button }));
    // The card opens once the open tab has been read (locally, nothing sent).
    expect(await screen.findByRole("region", { name: READ_CONSENT })).toBeTruthy();
  }
  const send = () => fireEvent.click(screen.getByRole("button", { name: "Send article text" }));
  // A story with no bill number: "Continue with cloud" needs no read approval (M5) and goes straight to the no-number result.
  async function openNoNumber() {
    render(<App />);
    fireEvent.click(await screen.findByRole("button", { name: "Continue with cloud" }));
    await screen.findByRole("button", { name: "Look for related bills" });
  }
  // The real searchRelated's ledger row (firebase.ts), including who chose the words.
  const searchWrites = () =>
    vi.mocked(fb.searchRelated).mockImplementation(async (input: { keywords: string[]; memberIds: string[]; chosenBy?: "device" | "cloud" }) => {
      await hoisted.ledger.append({ task: "Search for related bills", where: "lookup", door: "none", sent: searchSent(input.keywords, input.memberIds, "Open States", input.chosenBy) });
      return [];
    });

  it("Continue with cloud → consent card (replacing the state card) → Send → cloud loading line → cards; footer says article text went to the cloud", async () => {
    await openCloud();
    expect(screen.queryByRole("heading", { name: CANNOT_RUN })).toBeNull();
    expect(ai.approveCloudStep).not.toHaveBeenCalled();
    const release = holdRead();
    send();
    expect(await screen.findByText(CLOUD_LOADING)).toBeTruthy();
    expect(screen.getByRole("status").textContent).toBe(CLOUD_LOADING);
    expect(screen.queryByText(LOADING)).toBeNull();
    expect(consentCard()).toBeNull();
    await act(async () => release());
    expect(await screen.findByRole("heading", { name: "H.R. 1" })).toBeTruthy();
    expect(footer().textContent).toContain(CLOUD_FOOTER);
    expect(ai.approveCloudStep).toHaveBeenCalledTimes(1);
    expect(ai.cloudReader).toHaveBeenCalledWith(approvals[0]);
    expect(calls.map((c) => c.method)).toEqual(["checkCandidates", "checkTitleFits"]);
    expect(ai.checkCandidates).not.toHaveBeenCalled(); // the on-device reader is not used
    expect(ai.finishCloudStep).toHaveBeenCalledTimes(1);
    expect(ai.finishCloudStep).toHaveBeenCalledWith(approvals[0]);
    expect(screen.queryByRole("heading", { name: CANNOT_RUN })).toBeNull(); // one card at a time
    expect(readActivePage).toHaveBeenCalledTimes(1);
  });

  it("A: the consent is bound to the article read when the card opened; switching tabs before Send still sends that article", async () => {
    await openCloud();
    expect(screen.getByText("Article: House passes budget bill")).toBeTruthy();
    tabShows(OTHER_STORY); // the reader switched tabs while the card was open
    send();
    expect(await screen.findByRole("heading", { name: "H.R. 1" })).toBeTruthy();
    expect(readActivePage).toHaveBeenCalledTimes(1);
    expect(candidateInputs).toHaveLength(1);
    expect(candidateInputs[0]!.headline).toBe(BILL_STORY.title);
    expect(candidateInputs[0]!.items.map((i) => i.raw)).toEqual(["H.R. 1"]);
    expect(JSON.stringify(candidateInputs)).not.toContain("S. 5");
  });

  it("A: a tab that cannot be read opens no card, mints nothing, and shows the unreadable-page state", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    vi.mocked(readActivePage).mockRejectedValue(new Error("Cannot access a chrome-extension:// URL"));
    render(<App />);
    fireEvent.click(await screen.findByRole("button", { name: "Continue with cloud" }));
    expect(await screen.findByRole("heading", { name: "Sidebar could not read this page" })).toBeTruthy();
    expect(screen.getByText("Sidebar could not read this page. Select the text and try again.")).toBeTruthy();
    expect(consentCard()).toBeNull();
    expect(ai.approveCloudStep).not.toHaveBeenCalled();
    expect(ai.cloudReader).not.toHaveBeenCalled();
    expect(screen.queryByText(/The cloud read did not finish|privacy ledger shows what was sent/)).toBeNull();
    expect(screen.getByRole("contentinfo").textContent).not.toContain("Sent from this page");
    await expect(hoisted.ledger.mine()).resolves.toEqual([]);
    // Not a dead end: the reader can open the article's tab and try the cloud again.
    tabShows(BILL_STORY);
    fireEvent.click(screen.getByRole("button", { name: "Use cloud for this article" }));
    expect(await screen.findByRole("region", { name: READ_CONSENT })).toBeTruthy();
  });

  it("Stay on-device sends nothing, mints no approval, and returns to the state card", async () => {
    await openCloud();
    fireEvent.click(screen.getByRole("button", { name: "Stay on-device" }));
    expect(await screen.findByRole("heading", { name: CANNOT_RUN })).toBeTruthy();
    expect(consentCard()).toBeNull();
    expect(ai.approveCloudStep).not.toHaveBeenCalled();
    expect(ai.cloudReader).not.toHaveBeenCalled();
    expect(readActivePage).toHaveBeenCalledTimes(1); // the local read when the card opened
    await expect(hoisted.ledger.mine()).resolves.toEqual([]);
  });

  it("I4: the card takes focus; 'Stay on-device' gives it back to the control that opened the card", async () => {
    await openCloud();
    await vi.waitFor(() => expect(document.activeElement).toBe(screen.getByRole("heading", { name: READ_CONSENT }))); // focus moves in an effect
    fireEvent.click(screen.getByRole("button", { name: "Stay on-device" }));
    await vi.waitFor(() => expect(document.activeElement).toBe(screen.getByRole("button", { name: "Continue with cloud" })));
  });

  describe("M5: no consent when code already knows nothing would be sent", () => {
    it("a story with no bill number: no read card, nothing minted, the no-number result, 'Nothing has been sent.'", async () => {
      tabShows(NO_NUMBER_STORY);
      render(<App />);
      fireEvent.click(await screen.findByRole("button", { name: "Continue with cloud" }));
      expect(await screen.findByRole("heading", { name: "No bill number found in this story" })).toBeTruthy();
      expect(consentCard()).toBeNull();
      expect(ai.approveCloudStep).not.toHaveBeenCalled();
      expect(ai.cloudReader).not.toHaveBeenCalled();
      expect(ai.checkCandidates).not.toHaveBeenCalled();
      expect(fb.lookupBill).not.toHaveBeenCalled();
      expect(footer().textContent).toContain("Nothing has been sent.");
      await expect(hoisted.ledger.mine()).resolves.toEqual([]);
      // The related step still asks with its own card.
      fireEvent.click(screen.getByRole("button", { name: "Look for related bills" }));
      expect(consentCard(RELATED_CONSENT)).toBeTruthy();
      expect(ai.approveCloudStep).not.toHaveBeenCalled();
    });

    it("the top button still starts again on another article", async () => {
      tabShows(NO_NUMBER_STORY);
      render(<App />);
      fireEvent.click(await screen.findByRole("button", { name: "Continue with cloud" }));
      await screen.findByRole("heading", { name: "No bill number found in this story" });
      tabShows(BILL_STORY);
      fireEvent.click(screen.getByRole("button", { name: "Use cloud for this article" }));
      expect(await screen.findByRole("region", { name: READ_CONSENT })).toBeTruthy();
      expect(screen.getByText(`Article: ${BILL_STORY.title}`)).toBeTruthy();
    });
  });

  it("I4: 'Stay on-device' on the related card gives focus back to 'Look for related bills', drawn again after the card", async () => {
    tabShows(NO_NUMBER_STORY);
    await openNoNumber();
    const look = screen.getByRole("button", { name: "Look for related bills" });
    look.focus(); // a click focuses the button in Chrome; fireEvent.click does not
    fireEvent.click(look);
    expect(document.activeElement).toBe(screen.getByRole("heading", { name: RELATED_CONSENT }));
    fireEvent.click(screen.getByRole("button", { name: "Stay on-device" }));
    await vi.waitFor(() => expect(document.activeElement).toBe(screen.getByRole("button", { name: "Look for related bills" })));
  });

  it("M10: the no-model foot line sits directly above the footer, with the settings card open or not", async () => {
    render(<App />);
    const foot = await screen.findByText("On-device needs Chrome 139 or later on a desktop or laptop.");
    expect(foot.nextElementSibling).toBe(screen.getByRole("contentinfo"));
    expect(foot.className).not.toContain("mt-auto"); // one element takes the free space, not two
    fireEvent.click(within(screen.getByRole("contentinfo")).getByRole("button", { name: "Settings" }));
    expect(screen.getByText("On-device needs Chrome 139 or later on a desktop or laptop.").nextElementSibling).toBe(screen.getByRole("contentinfo"));
  });

  it("a saved cloudConsent 'always' (for public summaries) still shows the consent card", async () => {
    store = { cloudConsent: "always" };
    await openCloud();
    expect(ai.approveCloudStep).not.toHaveBeenCalled();
    expect(ai.cloudReader).not.toHaveBeenCalled();
  });

  it("On-device only: no cloud button anywhere", async () => {
    store = { aiMode: "device-only" };
    render(<App />);
    expect(await screen.findByText(/Sidebar is set to On-device only/)).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Continue with cloud" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Use cloud for this article" })).toBeNull();
  });

  it("cloudConsent 'never': no cloud button, checked after both settings have been read", async () => {
    store = { aiMode: "device-first", cloudConsent: "never" };
    const gets = vi.spyOn(chrome.storage.local, "get");
    render(<App />);
    expect(await screen.findByRole("heading", { name: CANNOT_RUN })).toBeTruthy();
    await vi.waitFor(() => expect(gets.mock.calls.map((c) => c[0])).toEqual(expect.arrayContaining(["aiMode", "cloudConsent"])));
    await act(async () => {
      await Promise.all(gets.mock.results.map((r) => r.value));
    });
    expect(screen.queryByRole("button", { name: "Continue with cloud" })).toBeNull();
  });

  it("the related step asks with its own card and approval; Stay returns to the prompt; Send searches through the cloud reader", async () => {
    tabShows(NO_NUMBER_STORY);
    searchWrites();
    await openNoNumber(); // M5: no bill number, so no read approval
    const look = screen.getByRole("button", { name: "Look for related bills" });
    // The related step will go to the cloud: the prompt must not promise "never the article".
    expect(screen.queryByText(/never the article/)).toBeNull();
    expect(screen.getByText(/so Sidebar will ask you first/)).toBeTruthy();
    fireEvent.click(look);
    expect(consentCard(RELATED_CONSENT)).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Look for related bills" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Stay on-device" }));
    expect(await screen.findByRole("button", { name: "Look for related bills" })).toBeTruthy();
    expect(ai.approveCloudStep).not.toHaveBeenCalled();
    expect(fb.searchRelated).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Look for related bills" }));
    send();
    expect(await screen.findByRole("heading", { name: "No pending legislation found for this story" })).toBeTruthy();
    expect(approvals.map((a) => a.step)).toEqual(["related"]);
    // No bill number: no read approval was needed (the pipeline stops before any model); the search used only its own.
    expect(calls).toEqual([{ method: "findIssues", approval: "approval-1" }]);
    expect(ai.findIssues).not.toHaveBeenCalled();
    expect(vi.mocked(ai.finishCloudStep).mock.calls).toEqual([[approvals[0]]]);
    expect(ai.cloudReader).toHaveBeenCalledTimes(1);
    expect(ai.cloudReader).toHaveBeenLastCalledWith(approvals[0]);
    // E: the cloud model chose the search words, and the ledger row says so.
    const searchRow = (await hoisted.ledger.mine()).find((r) => r.task === "Search for related bills")!;
    expect(searchRow.sent.startsWith("Search words chosen by the cloud model:")).toBe(true);
    expect(footer().textContent).toContain(`Sent from this page: topic keywords (rent increase notice). ${APPROVED}`);
    // After a cloud result whose results area has no filled button, the cloud button is the filled one.
    const again = screen.getByRole("button", { name: "Use cloud for this article" });
    expect(again.className).toContain("button--primary");
    expect(screen.queryByRole("button", { name: "Read this article" })).toBeNull();
  });

  it("a cloud search that finds no topic: says so, and the footer still says the article text was sent", async () => {
    tabShows(NO_NUMBER_STORY);
    searchWrites();
    cloudTopics = [];
    await openNoNumber();
    fireEvent.click(screen.getByRole("button", { name: "Look for related bills" }));
    await screen.findByRole("region", { name: RELATED_CONSENT });
    send();
    expect(await screen.findByRole("heading", { name: "No topic found to search for" })).toBeTruthy();
    expect(screen.getByText("Sidebar could not pick out a policy topic to search for in this story, so it searched no official records.")).toBeTruthy();
    expect(fb.searchRelated).not.toHaveBeenCalled();
    expect(footer().textContent).toContain("Sent from this page: article text, to the cloud with your approval.");
  });

  it("'Stay on-device' on the related card brings the prompt back with the places the reader chose; Send then searches them", async () => {
    tabShows(NO_NUMBER_STORY);
    searchWrites();
    await openNoNumber();
    fireEvent.click(screen.getByRole("checkbox", { name: "Congress" }));
    fireEvent.click(screen.getByRole("button", { name: "Look for related bills" }));
    await screen.findByRole("region", { name: RELATED_CONSENT });
    fireEvent.click(screen.getByRole("button", { name: "Stay on-device" }));
    await screen.findByRole("button", { name: "Look for related bills" });
    expect((screen.getByRole("checkbox", { name: "Wisconsin Legislature" }) as HTMLInputElement).checked).toBe(true);
    expect((screen.getByRole("checkbox", { name: "Congress" }) as HTMLInputElement).checked).toBe(false);
    expect(ai.approveCloudStep).not.toHaveBeenCalled();
    expect(fb.searchRelated).not.toHaveBeenCalled();
    expect(calls).toEqual([]);
    fireEvent.click(screen.getByRole("button", { name: "Look for related bills" }));
    await screen.findByRole("region", { name: RELATED_CONSENT });
    send();
    expect(await screen.findByRole("heading", { name: "No pending legislation found for this story" })).toBeTruthy();
    expect(vi.mocked(fb.searchRelated).mock.calls.map(([i]) => i.jurisdiction)).toEqual(["wi"]);
  });

  it("on the cloud path the places chosen before the consent card are searched after Send, and Retry asks again and searches them again", async () => {
    tabShows(NO_NUMBER_STORY);
    searchWrites();
    vi.mocked(fb.searchRelated).mockRejectedValueOnce(new Error("server down"));
    vi.spyOn(console, "error").mockImplementation(() => {});
    await openNoNumber();
    fireEvent.click(screen.getByRole("checkbox", { name: "Wisconsin Legislature" }));
    fireEvent.click(screen.getByRole("button", { name: "Look for related bills" }));
    await screen.findByRole("region", { name: RELATED_CONSENT });
    send();
    expect(await screen.findByRole("heading", { name: "Could not search the official records" })).toBeTruthy();
    expect(vi.mocked(fb.searchRelated).mock.calls.map(([i]) => i.jurisdiction)).toEqual(["us"]);
    fireEvent.click(screen.getByRole("button", { name: "Retry" }));
    await screen.findByRole("region", { name: RELATED_CONSENT }); // asked every time
    send();
    expect(await screen.findByRole("heading", { name: "No pending legislation found for this story" })).toBeTruthy();
    expect(vi.mocked(fb.searchRelated).mock.calls.map(([i]) => i.jurisdiction)).toEqual(["us", "us"]);
    expect(screen.getByText('Sidebar found the topic "rent increase notice" but no bill in Congress matches it yet.')).toBeTruthy();
    expect(approvals.map((a) => a.step)).toEqual(["related", "related"]);
  });

  it("a cloud read that fails part-way: the error state, the footer still says article text was sent, Try again opens a fresh consent card", async () => {
    failOn = "checkTitleFits";
    vi.spyOn(console, "error").mockImplementation(() => {});
    await openCloud();
    send();
    expect(await screen.findByRole("heading", { name: "The cloud read did not finish" })).toBeTruthy();
    expect(screen.getByText("Sidebar could not finish reading this article with the cloud model. The privacy ledger shows what was sent.")).toBeTruthy();
    expect(footer().textContent).toContain(APPROVED);
    expect(ai.finishCloudStep).toHaveBeenCalledTimes(1);
    expect(ai.finishCloudStep).toHaveBeenCalledWith(approvals[0]);
    expect(screen.queryByRole("heading", { name: CANNOT_RUN })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByRole("region", { name: READ_CONSENT })).toBeTruthy();
    const fresh = screen.getByRole("button", { name: "Send article text" });
    expect(fresh.hasAttribute("disabled")).toBe(false); // a new card, not the latched one
    failOn = null;
    fireEvent.click(fresh);
    expect(await screen.findByRole("heading", { name: "H.R. 1" })).toBeTruthy();
    expect(approvals).toHaveLength(2);
    expect(vi.mocked(ai.finishCloudStep).mock.calls).toEqual([[approvals[0]], [approvals[1]]]);
  });

  it("offline at the moment of Send: the approval is finished at once, nothing is sent, and Retry opens the consent card", async () => {
    await openCloud();
    setOnLine(false);
    send();
    expect(await screen.findByRole("heading", { name: "You are offline" })).toBeTruthy();
    expect(screen.getByText("The cloud model needs a connection, and the on-device model is not ready on this computer. Nothing has been sent.")).toBeTruthy();
    expect(ai.finishCloudStep).toHaveBeenCalledTimes(1);
    expect(ai.finishCloudStep).toHaveBeenCalledWith(approvals[0]);
    expect(ai.cloudReader).not.toHaveBeenCalled();
    expect(readActivePage).toHaveBeenCalledTimes(1); // only the local read when the card opened
    await expect(hoisted.ledger.mine()).resolves.toEqual([]);
    setOnLine(true);
    fireEvent.click(screen.getByRole("button", { name: "Retry" }));
    expect(await screen.findByRole("region", { name: READ_CONSENT })).toBeTruthy();
  });

  it("the network going away during a cloud read: the error state, and its return does not start another cloud read", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    // Online at Send, offline by the time the pipeline starts: it would end "offline" with lookups promised on reconnect.
    await openCloud();
    vi.mocked(fb.startFirebase).mockImplementationOnce(async () => {
      setOnLine(false);
    });
    send();
    expect(await screen.findByRole("heading", { name: "The cloud read did not finish" })).toBeTruthy();
    expect(screen.queryByText(/Status lookups will run when you reconnect/)).toBeNull();
    setOnLine(true);
    act(() => {
      window.dispatchEvent(new Event("online"));
    });
    await new Promise((r) => setTimeout(r, 30));
    expect(screen.queryByText(CLOUD_LOADING)).toBeNull();
    expect(readActivePage).toHaveBeenCalledTimes(1);
    expect(ai.approveCloudStep).toHaveBeenCalledTimes(1);
    expect(ai.finishCloudStep).toHaveBeenCalledTimes(1);
  });

  it("Retry on a lookup-error card of a cloud read opens the consent card; Send re-reads the same page and the footer keeps what was sent", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    lookupWrites(async () => {
      throw Object.assign(new Error("deadline exceeded"), { code: "functions/deadline-exceeded" });
    });
    await openCloud();
    send();
    expect(await screen.findByRole("heading", { name: "Could not reach the official record" })).toBeTruthy();
    // B: the cloud read sent the article's sentences, so the card must not say the article went nowhere.
    expect(screen.getByText(/did not respond\. The privacy ledger shows what was sent\.$/)).toBeTruthy();
    expect(screen.queryByText(/Your article was not sent anywhere/)).toBeNull();
    // The lookup-error card's Retry is the filled button, so the top cloud button is the secondary one.
    const top = screen.getByRole("button", { name: "Use cloud for this article" });
    expect(top.className).toContain("button--secondary");
    expect(top.className).toContain("border-[#D0D5DD]");
    fireEvent.click(screen.getByRole("button", { name: "Retry" }));
    expect(await screen.findByRole("region", { name: READ_CONSENT })).toBeTruthy();
    expect(screen.queryByText(CLOUD_LOADING)).toBeNull();
    expect(ai.approveCloudStep).toHaveBeenCalledTimes(1);
    lookupWrites(async () => hr1());
    send();
    expect(await screen.findByRole("heading", { name: "H.R. 1" })).toBeTruthy();
    expect(readActivePage).toHaveBeenCalledTimes(1); // the same page, not whatever tab is open now
    expect(ai.cloudReader).toHaveBeenLastCalledWith(approvals[1]);
    expect(footer().textContent).toContain(CLOUD_FOOTER);
    expect(vi.mocked(ai.finishCloudStep).mock.calls).toEqual([[approvals[0]], [approvals[1]]]);
  });

  it("the top 'Use cloud for this article' button opens the consent card for the tab open now, and hides while a read runs", async () => {
    await openCloud();
    send();
    expect(await screen.findByRole("heading", { name: "H.R. 1" })).toBeTruthy();
    tabShows(OTHER_STORY);
    fireEvent.click(screen.getByRole("button", { name: "Use cloud for this article" }));
    expect(await screen.findByRole("region", { name: READ_CONSENT })).toBeTruthy();
    expect(screen.getByText(`Article: ${OTHER_STORY.title}`)).toBeTruthy(); // the tab open now
    expect(screen.queryByRole("heading", { name: "H.R. 1" })).toBeNull(); // the card replaces the results while it is open
    const release = holdRead();
    send();
    expect(await screen.findByText(CLOUD_LOADING)).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Use cloud for this article" })).toBeNull();
    await act(async () => release());
    expect(await screen.findByRole("heading", { name: "H.R. 1" })).toBeTruthy(); // the fake lookup answers with H.R. 1's record
    expect(candidateInputs.map((i) => i.headline)).toEqual([BILL_STORY.title, OTHER_STORY.title]);
    expect(readActivePage).toHaveBeenCalledTimes(2);
  });

  describe("Settings", () => {
    it("the footer's Settings button shows the AI mode card above the footer; Settings again or Done hides it", async () => {
      render(<App />);
      const foot = screen.getByRole("contentinfo");
      const settings = within(foot).getByRole("button", { name: "Settings" });
      expect(settings.className).toContain("min-h-11");
      expect(screen.queryByRole("radiogroup", { name: "AI mode" })).toBeNull();
      fireEvent.click(settings);
      expect(screen.getByRole("radiogroup", { name: "AI mode" })).toBeTruthy();
      expect(settings.getAttribute("aria-expanded")).toBe("true");
      fireEvent.click(settings);
      expect(screen.queryByRole("radiogroup", { name: "AI mode" })).toBeNull();
      fireEvent.click(settings);
      fireEvent.click(screen.getByRole("button", { name: "Done" }));
      expect(screen.queryByRole("radiogroup", { name: "AI mode" })).toBeNull();
    });

    it("the card links to all settings, which open in their own page", () => {
      render(<App />);
      fireEvent.click(within(screen.getByRole("contentinfo")).getByRole("button", { name: "Settings" }));
      fireEvent.click(screen.getByRole("button", { name: "All settings" }));
      expect(chrome.tabs.create).toHaveBeenCalledWith({ url: expect.stringContaining("settings.html") });
    });

    it("choosing On-device only writes the store and removes the cloud button at once", async () => {
      render(<App />);
      expect(await screen.findByRole("button", { name: "Continue with cloud" })).toBeTruthy();
      fireEvent.click(within(screen.getByRole("contentinfo")).getByRole("button", { name: "Settings" }));
      fireEvent.click(screen.getByRole("radio", { name: "On-device only" }));
      expect(await screen.findByText(/Sidebar is set to On-device only/)).toBeTruthy();
      expect(screen.queryByRole("button", { name: "Continue with cloud" })).toBeNull();
      expect(store.aiMode).toBe("device-only");
      fireEvent.click(screen.getByRole("radio", { name: "On-device first" }));
      expect(await screen.findByRole("button", { name: "Continue with cloud" })).toBeTruthy();
    });
  });

  describe("the card closes and nothing is sent when the cloud stops being an option", () => {
    it("switching AI mode to On-device only while the consent card is open", async () => {
      await openCloud();
      fireEvent.click(within(screen.getByRole("contentinfo")).getByRole("button", { name: "Settings" }));
      fireEvent.click(screen.getByRole("radio", { name: "On-device only" }));
      await vi.waitFor(() => expect(consentCard()).toBeNull());
      expect(screen.queryByRole("button", { name: "Send article text" })).toBeNull();
      expect(ai.approveCloudStep).not.toHaveBeenCalled();
      fireEvent.click(screen.getByRole("radio", { name: "On-device first" }));
      await screen.findByRole("button", { name: "Continue with cloud" });
      expect(consentCard()).toBeNull(); // closed, not hidden: it does not come back by itself
    });

    it("cloudConsent becoming 'never' (set from another Sidebar page) while the card is open", async () => {
      await openCloud();
      await setStored({ cloudConsent: "never" });
      await vi.waitFor(() => expect(consentCard()).toBeNull());
      expect(ai.approveCloudStep).not.toHaveBeenCalled();
    });

    it("AI mode becoming On-device only while a cloud read runs: the cloud reader refuses, nothing is written, and the panel returns to the no-model card", async () => {
      vi.spyOn(console, "error").mockImplementation(() => {});
      await openCloud();
      const release = holdRead();
      send();
      await screen.findByText(CLOUD_LOADING);
      await setStored({ aiMode: "device-only" });
      await act(async () => release());
      // The door refused; with no model and no cloud, the panel goes back to the no-model card (F: no dead end).
      expect(await screen.findByText(/Sidebar is set to On-device only/)).toBeTruthy();
      expect(screen.getByRole("heading", { name: CANNOT_RUN })).toBeTruthy();
      expect(screen.queryByRole("heading", { name: "The cloud read did not finish" })).toBeNull();
      expect(calls.map((c) => c.method)).toEqual(["checkCandidates"]);
      expect(await hoisted.ledger.mine()).toEqual([]); // the refused call wrote nothing
      expect(ai.finishCloudStep).toHaveBeenCalledTimes(1);
    });

    it("the model becoming available while the card is open", async () => {
      vi.useFakeTimers({ shouldAdvanceTime: true });
      try {
        vi.mocked(ai.getModelStatus).mockResolvedValue("downloading" as never);
        await openCloud("Use cloud for this article");
        vi.mocked(ai.getModelStatus).mockResolvedValue("available" as never);
        await act(async () => {
          vi.advanceTimersByTime(3100);
        });
        await vi.waitFor(() => expect(consentCard()).toBeNull());
        expect(await screen.findByRole("button", { name: "Read this article" })).toBeTruthy();
        expect(ai.approveCloudStep).not.toHaveBeenCalled();
        expect(ai.cloudReader).not.toHaveBeenCalled();
      } finally {
        vi.useRealTimers();
      }
    });
  });

  it("Wait for download, then the model becomes available: the panel reads the open tab on the device", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    try {
      vi.mocked(ai.getModelStatus).mockResolvedValue("downloading" as never);
      render(<App />);
      fireEvent.click(await screen.findByRole("button", { name: "Wait for download" }));
      expect(await screen.findByText(/Sidebar will read this article when the download finishes/)).toBeTruthy();
      expect(readActivePage).not.toHaveBeenCalled();
      vi.mocked(ai.getModelStatus).mockResolvedValue("available" as never);
      await act(async () => {
        vi.advanceTimersByTime(3100);
      });
      expect(await screen.findByRole("heading", { name: "H.R. 1" })).toBeTruthy();
      expect(readActivePage).toHaveBeenCalledTimes(1);
      expect(ai.checkCandidates).toHaveBeenCalled(); // on the device
      expect(ai.cloudReader).not.toHaveBeenCalled();
      expect(footer().textContent).toContain(BILL_ONLY);
    } finally {
      vi.useRealTimers();
    }
  });

  describe("I3: 'Wait for download' reads only the article it was pressed for", () => {
    const pressWaitThenModelArrives = async (between: () => void) => {
      vi.mocked(ai.getModelStatus).mockResolvedValue("downloading" as never);
      render(<App />);
      fireEvent.click(await screen.findByRole("button", { name: "Wait for download" }));
      await vi.waitFor(() => expect(activeTabUrl).toHaveBeenCalledTimes(1)); // the article is recorded at the press
      between();
      vi.mocked(ai.getModelStatus).mockResolvedValue("available" as never);
      await act(async () => {
        vi.advanceTimersByTime(3100);
      });
    };
    beforeEach(() => vi.useFakeTimers({ shouldAdvanceTime: true }));
    afterEach(() => vi.useRealTimers());

    it("the same article is still in front (its #fragment may differ): it is read, on the device", async () => {
      await pressWaitThenModelArrives(() => tabShows({ ...BILL_STORY, url: `${BILL_STORY.url}#comments` }));
      expect(await screen.findByRole("heading", { name: "H.R. 1" })).toBeTruthy();
      expect(readActivePage).toHaveBeenCalledTimes(1);
      expect(ai.checkCandidates).toHaveBeenCalled();
      expect(ai.cloudReader).not.toHaveBeenCalled();
    });

    it("another tab is in front: nothing is read, and the idle state offers 'Read this article'", async () => {
      await pressWaitThenModelArrives(() => tabShows(OTHER_STORY));
      expect(await screen.findByRole("button", { name: "Read this article" })).toBeTruthy();
      await act(async () => {
        await new Promise((r) => setTimeout(r, 30));
      });
      expect(readActivePage).not.toHaveBeenCalled();
      expect(ai.checkCandidates).not.toHaveBeenCalled();
      expect(fb.lookupBill).not.toHaveBeenCalled();
      expect(screen.queryByText(LOADING)).toBeNull();
      expect(screen.queryByText(/Sidebar will read this article when the download finishes/)).toBeNull();
      await expect(hoisted.ledger.mine()).resolves.toEqual([]);
    });

    it("the same article is in front but cannot be read: the panel says so instead of going quiet", async () => {
      vi.spyOn(console, "error").mockImplementation(() => {});
      await pressWaitThenModelArrives(() => vi.mocked(readActivePage).mockRejectedValue(new Error("Cannot access contents of the page")));
      expect(await screen.findByText("Sidebar could not read this page. Select the text and try again.")).toBeTruthy();
      expect(ai.checkCandidates).not.toHaveBeenCalled();
      await expect(hoisted.ledger.mine()).resolves.toEqual([]);
    });
  });

  it("B: a related search that fails after a cloud read does not say the article went nowhere", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    lookupWrites(async () => {
      throw Object.assign(new Error("no such bill"), { code: "functions/not-found" });
    });
    await openCloud();
    send();
    const look = await screen.findByRole("button", { name: "Look for related bills" }); // the number matched no record
    expect(calls.map((c) => c.method)).toEqual(["checkCandidates"]); // the cloud read sent the sentences
    fireEvent.click(look);
    await screen.findByRole("region", { name: RELATED_CONSENT });
    setOnLine(false);
    send();
    expect(await screen.findByRole("heading", { name: "Could not search the official records" })).toBeTruthy();
    expect(screen.getByText("This story does not cite a bill number, and the search for related bills did not finish. The privacy ledger shows what was sent.")).toBeTruthy();
    expect(screen.queryByText(/Your article was not sent anywhere/)).toBeNull();
  });

  describe("C: the ledger cannot be read after a cloud step: the footer makes no claim", () => {
    const claims = () => screen.getByRole("contentinfo").textContent!;
    beforeEach(() => vi.spyOn(console, "error").mockImplementation(() => {}));

    it("a cloud read that finished", async () => {
      await openCloud();
      vi.spyOn(hoisted.ledger, "mine").mockRejectedValue(new Error("storage unavailable"));
      send();
      expect(await screen.findByRole("heading", { name: "H.R. 1" })).toBeTruthy();
      expect(claims()).not.toContain("Nothing has been sent.");
      expect(claims()).not.toContain("Sent from this page");
      expect(within(screen.getByRole("contentinfo")).getByRole("button", { name: "View privacy ledger" })).toBeTruthy();
    });

    it("a cloud read that failed", async () => {
      failOn = "checkCandidates";
      await openCloud();
      vi.spyOn(hoisted.ledger, "mine").mockRejectedValue(new Error("storage unavailable"));
      send();
      expect(await screen.findByRole("heading", { name: "The cloud read did not finish" })).toBeTruthy();
      expect(claims()).not.toContain("Nothing has been sent.");
      expect(claims()).not.toContain("Sent from this page");
    });

    it("a cloud related search", async () => {
      tabShows(NO_NUMBER_STORY);
      searchWrites();
      await openNoNumber();
      fireEvent.click(screen.getByRole("button", { name: "Look for related bills" }));
      await screen.findByRole("region", { name: RELATED_CONSENT });
      expect(claims()).toContain("Nothing has been sent."); // true so far: the read sent nothing
      vi.spyOn(hoisted.ledger, "mine").mockRejectedValue(new Error("storage unavailable"));
      send();
      expect(await screen.findByRole("heading", { name: "No pending legislation found for this story" })).toBeTruthy();
      expect(claims()).not.toContain("Nothing has been sent.");
      expect(claims()).not.toContain("Sent from this page");
    });
  });

  describe("F: no dead ends when the cloud is switched off and there is no model", () => {
    const switchOff = async () => {
      fireEvent.click(within(screen.getByRole("contentinfo")).getByRole("button", { name: "Settings" }));
      fireEvent.click(screen.getByRole("radio", { name: "On-device only" }));
      await vi.waitFor(() => expect(screen.getByRole("radio", { name: "On-device only" }).getAttribute("aria-checked")).toBe("true"));
    };

    it("'The cloud read did not finish' goes back to the no-model card", async () => {
      vi.spyOn(console, "error").mockImplementation(() => {});
      failOn = "checkCandidates";
      await openCloud();
      send();
      expect(await screen.findByRole("heading", { name: "The cloud read did not finish" })).toBeTruthy();
      await switchOff();
      expect(await screen.findByRole("heading", { name: CANNOT_RUN })).toBeTruthy();
      expect(screen.queryByRole("heading", { name: "The cloud read did not finish" })).toBeNull();
      expect(screen.getByText(/Sidebar is set to On-device only, so it will not use the cloud\./)).toBeTruthy();
    });

    it("M11: 'Sidebar could not read this page' goes back to the no-model card", async () => {
      vi.spyOn(console, "error").mockImplementation(() => {});
      vi.mocked(readActivePage).mockRejectedValue(new Error("Cannot access a chrome-extension:// URL"));
      render(<App />);
      fireEvent.click(await screen.findByRole("button", { name: "Continue with cloud" }));
      expect(await screen.findByRole("heading", { name: "Sidebar could not read this page" })).toBeTruthy();
      await switchOff();
      expect(await screen.findByRole("heading", { name: CANNOT_RUN })).toBeTruthy();
      expect(screen.queryByRole("heading", { name: "Sidebar could not read this page" })).toBeNull();
      expect(screen.getByText(/Sidebar is set to On-device only, so it will not use the cloud\./)).toBeTruthy();
    });

    it("a no-number result shows the plain card, without a 'Look for related bills' button that cannot work", async () => {
      tabShows(NO_NUMBER_STORY);
      await openNoNumber();
      await switchOff();
      await vi.waitFor(() => expect(screen.queryByRole("button", { name: "Look for related bills" })).toBeNull());
      expect(screen.getByRole("heading", { name: "No bill number found in this story" })).toBeTruthy();
      expect(screen.getByText("Sidebar read this article on your device and did not find a bill cited by number.")).toBeTruthy();
    });

    it("a cloud result with cards stays on screen", async () => {
      await openCloud();
      send();
      expect(await screen.findByRole("heading", { name: "H.R. 1" })).toBeTruthy();
      await switchOff();
      await vi.waitFor(() => expect(store.aiMode).toBe("device-only"));
      expect(screen.getByRole("heading", { name: "H.R. 1" })).toBeTruthy();
      expect(screen.queryByRole("button", { name: "Use cloud for this article" })).toBeNull();
    });
  });

  describe("G: the settings card", () => {
    it("a mode chosen before the first read of the store finishes is not overwritten by it", async () => {
      let late: (v: Record<string, unknown>) => void = () => {};
      const realGet = chrome.storage.local.get;
      let first = true;
      // No change events here: their reload would land after the stale read by luck and hide the bug (Chrome does not order them).
      (chrome.storage as unknown as { onChanged: unknown }).onChanged = undefined;
      chrome.storage.local.get = (async (key: string) => {
        if (key === "aiMode" && first) {
          first = false;
          return new Promise((resolve) => (late = resolve));
        }
        return realGet(key);
      }) as never;
      render(<App />);
      fireEvent.click(within(screen.getByRole("contentinfo")).getByRole("button", { name: "Settings" }));
      fireEvent.click(screen.getByRole("radio", { name: "On-device only" }));
      await vi.waitFor(() => expect(screen.getByRole("radio", { name: "On-device only" }).getAttribute("aria-checked")).toBe("true"));
      await act(async () => {
        await new Promise((r) => setTimeout(r, 20)); // the save and its own reload finish first
      });
      expect(store.aiMode).toBe("device-only");
      await act(async () => {
        late({ aiMode: "device-first" }); // the stale first read lands last
        await new Promise((r) => setTimeout(r, 20));
      });
      expect(screen.getByRole("radio", { name: "On-device only" }).getAttribute("aria-checked")).toBe("true");
      expect(screen.queryByRole("button", { name: "Continue with cloud" })).toBeNull();
    });

    it("a failed save shows the stored mode and says so; no unsaved mode is ever shown", async () => {
      vi.spyOn(console, "error").mockImplementation(() => {});
      render(<App />);
      expect(await screen.findByRole("button", { name: "Continue with cloud" })).toBeTruthy();
      chrome.storage.local.set = (async () => {
        throw new Error("quota");
      }) as never;
      fireEvent.click(within(screen.getByRole("contentinfo")).getByRole("button", { name: "Settings" }));
      fireEvent.click(screen.getByRole("radio", { name: "On-device only" }));
      expect(screen.getByRole("radio", { name: "On-device first" }).getAttribute("aria-checked")).toBe("true");
      expect(await screen.findByText("Could not save this setting. Try again.")).toBeTruthy();
      expect(screen.getByRole("radio", { name: "On-device first" }).getAttribute("aria-checked")).toBe("true");
      expect(screen.getByRole("radio", { name: "On-device only" }).getAttribute("aria-checked")).toBe("false");
      expect(screen.getByRole("button", { name: "Continue with cloud" })).toBeTruthy();
    });

    it("opening the card moves focus to its heading", async () => {
      render(<App />);
      fireEvent.click(within(screen.getByRole("contentinfo")).getByRole("button", { name: "Settings" }));
      const heading = screen.getByRole("heading", { name: "Settings" });
      expect(document.activeElement).toBe(heading);
      expect(heading.getAttribute("tabindex")).toBe("-1");
    });
  });

  describe("I2: a remembered 'never' says why the cloud is gone, and Settings gives the way back", () => {
    const NEVER = "Cloud consent is set to Never, so Sidebar will not use the cloud. You can change this in Settings.";
    const openSettings = () => fireEvent.click(within(screen.getByRole("contentinfo")).getByRole("button", { name: "Settings" }));
    const pressed = (group: string) =>
      [...screen.getByRole("radiogroup", { name: group }).querySelectorAll("[role=radio]")].filter((b) => b.getAttribute("aria-checked") === "true").map((b) => b.textContent);

    it("the no-model card says consent is Never; choosing 'Ask every time' in Settings brings the cloud back at once", async () => {
      store = { cloudConsent: "never" };
      render(<App />);
      expect(await screen.findByText(new RegExp(`${NEVER.replace(/[.]/g, "\\.")}$`))).toBeTruthy();
      expect(screen.queryByRole("button", { name: "Continue with cloud" })).toBeNull();
      openSettings();
      await vi.waitFor(() => expect(pressed("Cloud consent")).toEqual(["Never"]));
      fireEvent.click(screen.getByRole("radio", { name: "Ask every time" }));
      expect(await screen.findByRole("button", { name: "Continue with cloud" })).toBeTruthy();
      expect(store.cloudConsent).toBe("ask");
      expect(pressed("Cloud consent")).toEqual(["Ask every time"]);
      expect(screen.queryByText(new RegExp(NEVER.slice(0, 30)))).toBeNull();
    });

    it("On-device only and consent Never together: the On-device only sentence alone", async () => {
      store = { aiMode: "device-only", cloudConsent: "never" };
      render(<App />);
      expect(await screen.findByText(/Sidebar is set to On-device only, so it will not use the cloud\.$/)).toBeTruthy();
      await act(async () => {
        await new Promise((r) => setTimeout(r, 20)); // both settings read
      });
      expect(screen.queryByText(/Cloud consent is set to Never/)).toBeNull();
    });

    it("choosing 'Never' in Settings hides the cloud and says why", async () => {
      render(<App />);
      expect(await screen.findByRole("button", { name: "Continue with cloud" })).toBeTruthy();
      openSettings();
      fireEvent.click(screen.getByRole("radio", { name: "Never" }));
      expect(await screen.findByText(new RegExp(NEVER.slice(0, 40)))).toBeTruthy();
      expect(screen.queryByRole("button", { name: "Continue with cloud" })).toBeNull();
      expect(store.cloudConsent).toBe("never");
    });

    it("'Always allow' chosen in Settings still never approves an article read", async () => {
      render(<App />);
      await screen.findByRole("button", { name: "Continue with cloud" });
      openSettings();
      fireEvent.click(screen.getByRole("radio", { name: "Always allow" }));
      await vi.waitFor(() => expect(store.cloudConsent).toBe("always"));
      fireEvent.click(screen.getByRole("button", { name: "Continue with cloud" }));
      expect(await screen.findByRole("region", { name: READ_CONSENT })).toBeTruthy();
      expect(ai.approveCloudStep).not.toHaveBeenCalled();
      expect(ai.cloudReader).not.toHaveBeenCalled();
    });

    it("a failed consent save keeps the stored choice pressed and says so", async () => {
      vi.spyOn(console, "error").mockImplementation(() => {});
      render(<App />);
      await screen.findByRole("button", { name: "Continue with cloud" });
      openSettings();
      await vi.waitFor(() => expect(pressed("Cloud consent")).toEqual(["Ask every time"]));
      chrome.storage.local.set = (async () => {
        throw new Error("quota");
      }) as never;
      fireEvent.click(screen.getByRole("radio", { name: "Never" }));
      expect(await screen.findByText("Could not save this setting. Try again.")).toBeTruthy();
      expect(pressed("Cloud consent")).toEqual(["Ask every time"]);
      expect(screen.getByRole("button", { name: "Continue with cloud" })).toBeTruthy();
    });
  });

  describe("M12: the settings card when the AI mode cannot be read", () => {
    it("shows neither mode as selected, says it could not read the setting, and offers no cloud", async () => {
      vi.spyOn(console, "error").mockImplementation(() => {});
      const realGet = chrome.storage.local.get;
      chrome.storage.local.get = (async (key: string) => {
        if (key === "aiMode") throw new Error("storage unavailable");
        return realGet(key);
      }) as never;
      render(<App />);
      fireEvent.click(within(screen.getByRole("contentinfo")).getByRole("button", { name: "Settings" }));
      expect(await screen.findByText("Could not read this setting.")).toBeTruthy();
      for (const name of ["On-device only", "On-device first"]) expect(screen.getByRole("radio", { name }).getAttribute("aria-checked")).toBe("false");
      expect(screen.queryByRole("button", { name: "Continue with cloud" })).toBeNull();
    });

    it("Done returns focus to the footer's Settings button", async () => {
      render(<App />);
      const settings = within(screen.getByRole("contentinfo")).getByRole("button", { name: "Settings" });
      fireEvent.click(settings);
      fireEvent.click(screen.getByRole("button", { name: "Done" }));
      expect(document.activeElement).toBe(settings);
    });
  });

  describe("Fix 2: the cards read the same ledger rows as the footer", () => {
    const deadline = () => Object.assign(new Error("deadline exceeded"), { code: "functions/deadline-exceeded" });
    const modelArrives = async () => {
      vi.mocked(ai.getModelStatus).mockResolvedValue("available" as never);
      await act(async () => {
        vi.advanceTimersByTime(3100);
      });
      await screen.findByRole("button", { name: "Read this article" });
    };
    beforeEach(() => {
      vi.useFakeTimers({ shouldAdvanceTime: true });
      vi.spyOn(console, "error").mockImplementation(() => {});
      vi.mocked(ai.getModelStatus).mockResolvedValue("downloading" as never);
    });
    afterEach(() => vi.useRealTimers());

    it("1: a cloud read, then the model arrives and Retry re-reads the same page on the device: the lookup-error card still says the ledger shows what was sent", async () => {
      lookupWrites(async () => {
        throw deadline();
      });
      await openCloud("Use cloud for this article");
      send();
      expect(await screen.findByRole("heading", { name: "Could not reach the official record" })).toBeTruthy();
      await modelArrives();
      fireEvent.click(screen.getByRole("button", { name: "Retry" }));
      await vi.waitFor(() => expect(ai.checkCandidates).toHaveBeenCalled()); // read again on the device this time
      expect(await screen.findByRole("heading", { name: "Could not reach the official record" })).toBeTruthy();
      expect(screen.getByText(/did not respond\. The privacy ledger shows what was sent\.$/)).toBeTruthy();
      expect(screen.queryByText(/Your article was not sent anywhere/)).toBeNull();
      expect(footer().textContent).toContain(APPROVED); // the card and the footer agree
      expect(approvals).toHaveLength(1);
    });

    it("1: a cloud related attempt, then a device retry: the related error card still says the ledger shows what was sent", async () => {
      lookupWrites(async () => {
        throw Object.assign(new Error("no such bill"), { code: "functions/not-found" });
      });
      vi.mocked(ai.findIssues).mockResolvedValue({ topics: ["rent increase notice"], billTerms: [], jurisdiction: "Wisconsin", lawmakers: [] } as never);
      vi.mocked(fb.searchRelated).mockRejectedValue(new Error("server down"));
      await openCloud("Use cloud for this article");
      send();
      fireEvent.click(await screen.findByRole("button", { name: "Look for related bills" }));
      await screen.findByRole("region", { name: RELATED_CONSENT });
      send();
      expect(await screen.findByRole("heading", { name: "Could not search the official records" })).toBeTruthy();
      expect(approvals.map((a) => a.step)).toEqual(["read", "related"]); // one approval per step, on one article
      expect(ai.cloudReader).toHaveBeenLastCalledWith(approvals[1]); // the search used its own approval, not the read's
      expect(vi.mocked(ai.finishCloudStep).mock.calls.map(([a]) => a)).toEqual(approvals); // and both were ended
      await modelArrives();
      fireEvent.click(screen.getByRole("button", { name: "Retry" }));
      await vi.waitFor(() => expect(ai.findIssues).toHaveBeenCalled()); // on the device this time
      expect(await screen.findByRole("heading", { name: "Could not search the official records" })).toBeTruthy();
      expect(screen.getByText("This story does not cite a bill number, and the search for related bills did not finish. The privacy ledger shows what was sent.")).toBeTruthy();
      expect(footer().textContent).toContain(APPROVED);
    });
  });

  it("2: related bills found by a cloud search say they were checked with the cloud model and carry the Cloud badge", async () => {
    tabShows(NO_NUMBER_STORY);
    vi.mocked(fb.searchRelated).mockImplementation(async (input: { jurisdiction: "wi" | "us"; keywords: string[]; memberIds: string[]; chosenBy?: "device" | "cloud" }) => {
      await hoisted.ledger.append({ task: "Search for related bills", where: "lookup", door: "none", sent: searchSent(input.keywords, input.memberIds, "Open States", input.chosenBy) });
      return input.jurisdiction === "wi" ? [{ billId: "wi-2025-ab-100", title: "Rent increase notice for tenants", sponsorId: null, matched: ["rent increase notice"] }] : [];
    });
    await openNoNumber();
    fireEvent.click(screen.getByRole("button", { name: "Look for related bills" }));
    await screen.findByRole("region", { name: RELATED_CONSENT });
    send();
    const section = await screen.findByRole("region", { name: "Related bills" });
    expect(within(section).getByText(/Sidebar checked 1 official bill from Wisconsin and Congress with the cloud model\. Showing 1 that shares this story's subject\./)).toBeTruthy();
    expect(within(section).getByText("Cloud")).toBeTruthy();
    expect(within(section).queryByText("On-device")).toBeNull();
    expect(calls.map((c) => c.method)).toEqual(["findIssues", "judgeRelatedMany"]);
  });

  it("3: offline at Send when re-reading a page already read in the cloud: 'Nothing more has been sent.'", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    lookupWrites(async () => {
      throw Object.assign(new Error("deadline exceeded"), { code: "functions/deadline-exceeded" });
    });
    await openCloud();
    send();
    expect(await screen.findByRole("heading", { name: "Could not reach the official record" })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Retry" }));
    await screen.findByRole("region", { name: READ_CONSENT });
    setOnLine(false);
    send();
    expect(await screen.findByRole("heading", { name: "You are offline" })).toBeTruthy();
    expect(screen.getByText("The cloud model needs a connection, and the on-device model is not ready on this computer. Nothing more has been sent.")).toBeTruthy();
    expect(footer().textContent).toContain(APPROVED);
  });

  it("4: a page too short for the pipeline opens no card and mints nothing", async () => {
    tabShows({ title: "Short page", text: "Too short to read as an article.", url: "https://news.example.com/short" });
    render(<App />);
    fireEvent.click(await screen.findByRole("button", { name: "Continue with cloud" }));
    expect(await screen.findByRole("heading", { name: "Sidebar could not read this page" })).toBeTruthy();
    expect(consentCard()).toBeNull();
    expect(ai.approveCloudStep).not.toHaveBeenCalled();
    expect(ai.cloudReader).not.toHaveBeenCalled();
  });

  describe("Fix 3: rows are kept per article, so cards and footer cannot lose what was sent", () => {
    const MORE = "The cloud model needs a connection, and the on-device model is not ready on this computer. Nothing more has been sent.";
    const NOTHING = "The cloud model needs a connection, and the on-device model is not ready on this computer. Nothing has been sent.";

    it("N1: 'Use cloud for this article' on a finished cloud view of the same article, offline at Send: 'Nothing more has been sent.'", async () => {
      await openCloud();
      send();
      expect(await screen.findByRole("heading", { name: "H.R. 1" })).toBeTruthy();
      fireEvent.click(screen.getByRole("button", { name: "Use cloud for this article" }));
      await screen.findByRole("region", { name: READ_CONSENT });
      setOnLine(false);
      send();
      expect(await screen.findByRole("heading", { name: "You are offline" })).toBeTruthy();
      expect(screen.getByText(MORE)).toBeTruthy();
      expect(footer().textContent).toContain(CLOUD_FOOTER);
      expect(readActivePage).toHaveBeenCalledTimes(2); // a fresh object for the same page
    });

    it("N1: 'Try again' after a cloud read that sent text and did not finish, offline at Send: 'Nothing more has been sent.'", async () => {
      vi.spyOn(console, "error").mockImplementation(() => {});
      failOn = "checkTitleFits";
      await openCloud();
      send();
      expect(await screen.findByRole("heading", { name: "The cloud read did not finish" })).toBeTruthy();
      fireEvent.click(screen.getByRole("button", { name: "Try again" }));
      await screen.findByRole("region", { name: READ_CONSENT });
      setOnLine(false);
      send();
      expect(await screen.findByRole("heading", { name: "You are offline" })).toBeTruthy();
      expect(screen.getByText(MORE)).toBeTruthy();
      expect(footer().textContent).toContain(APPROVED);
    });

    it("N1: 'Retry' on the offline card of an article that already sent text: still 'Nothing more has been sent.'", async () => {
      await openCloud();
      send();
      expect(await screen.findByRole("heading", { name: "H.R. 1" })).toBeTruthy();
      fireEvent.click(screen.getByRole("button", { name: "Use cloud for this article" }));
      await screen.findByRole("region", { name: READ_CONSENT });
      setOnLine(false);
      send();
      expect(await screen.findByText(MORE)).toBeTruthy();
      fireEvent.click(screen.getByRole("button", { name: "Retry" }));
      await screen.findByRole("region", { name: READ_CONSENT });
      send();
      expect(await screen.findByText(MORE)).toBeTruthy();
      expect(footer().textContent).toContain(CLOUD_FOOTER);
      expect(ai.finishCloudStep).toHaveBeenCalledTimes(3);
    });

    it("N2: a cloud read, then the model arrives, then 'Read this article' and a device lookup error: card and footer still say text was sent", async () => {
      vi.useFakeTimers({ shouldAdvanceTime: true });
      try {
        vi.spyOn(console, "error").mockImplementation(() => {});
        lookupWrites(async () => {
          throw Object.assign(new Error("deadline exceeded"), { code: "functions/deadline-exceeded" });
        });
        vi.mocked(ai.getModelStatus).mockResolvedValue("downloading" as never);
        await openCloud("Use cloud for this article");
        send();
        expect(await screen.findByRole("heading", { name: "Could not reach the official record" })).toBeTruthy();
        vi.mocked(ai.getModelStatus).mockResolvedValue("available" as never);
        await act(async () => {
          vi.advanceTimersByTime(3100);
        });
        fireEvent.click(await screen.findByRole("button", { name: "Read this article" })); // a fresh read of the open tab
        await vi.waitFor(() => expect(ai.checkCandidates).toHaveBeenCalled());
        expect(await screen.findByRole("heading", { name: "Could not reach the official record" })).toBeTruthy();
        expect(screen.getByText(/did not respond\. The privacy ledger shows what was sent\.$/)).toBeTruthy();
        expect(footer().textContent).toContain(APPROVED);
        expect(readActivePage).toHaveBeenCalledTimes(2);
      } finally {
        vi.useRealTimers();
      }
    });

    it("N3: a cloud related step whose call failed before its ledger row was written: the error card does not say the article went nowhere", async () => {
      vi.spyOn(console, "error").mockImplementation(() => {});
      tabShows(NO_NUMBER_STORY);
      silentFailOn = "findIssues";
      await openNoNumber();
      fireEvent.click(screen.getByRole("button", { name: "Look for related bills" }));
      await screen.findByRole("region", { name: RELATED_CONSENT });
      send();
      expect(await screen.findByRole("heading", { name: "Could not search the official records" })).toBeTruthy();
      await expect(hoisted.ledger.mine()).resolves.toEqual([]); // no row to read
      expect(screen.getByText("This story does not cite a bill number, and the search for related bills did not finish. The privacy ledger shows what was sent.")).toBeTruthy();
    });

    it("a different URL starts its own rows: A sent text, the tab now shows B, offline at Send for B says 'Nothing has been sent.'", async () => {
      await openCloud();
      send();
      expect(await screen.findByRole("heading", { name: "H.R. 1" })).toBeTruthy();
      tabShows(OTHER_STORY);
      fireEvent.click(screen.getByRole("button", { name: "Use cloud for this article" }));
      expect(await screen.findByText(`Article: ${OTHER_STORY.title}`)).toBeTruthy();
      setOnLine(false);
      send();
      expect(await screen.findByRole("heading", { name: "You are offline" })).toBeTruthy();
      expect(screen.getByText(NOTHING)).toBeTruthy();
      expect(footer().textContent).toContain("Nothing has been sent.");
      expect(footer().textContent).not.toContain(APPROVED);
    });
  });

  describe("Fix 4: a cloud call that left no ledger row", () => {
    const MORE = "The cloud model needs a connection, and the on-device model is not ready on this computer. Nothing more has been sent.";
    const claims = () => screen.getByRole("contentinfo").textContent!;
    beforeEach(() => vi.spyOn(console, "error").mockImplementation(() => {}));

    it("4: the cloud reader was called but the ledger holds no row of that approval: no claim, then and after later reads; offline at Send says 'Nothing more has been sent.'", async () => {
      silentFailOn = "checkCandidates";
      await openCloud();
      send();
      expect(await screen.findByRole("heading", { name: "The cloud read did not finish" })).toBeTruthy();
      expect(calls).toEqual([{ method: "checkCandidates", approval: "approval-1" }]);
      await expect(hoisted.ledger.mine()).resolves.toEqual([]); // the call was made; its row was never written
      expect(claims()).not.toContain("Nothing has been sent.");
      expect(claims()).not.toContain("Sent from this page");
      fireEvent.click(screen.getByRole("button", { name: "Try again" }));
      await screen.findByRole("region", { name: READ_CONSENT });
      expect(claims()).not.toContain("Nothing has been sent."); // the card's footer is this article's too
      setOnLine(false);
      send();
      expect(await screen.findByRole("heading", { name: "You are offline" })).toBeTruthy();
      expect(screen.getByText(MORE)).toBeTruthy();
      expect(claims()).not.toContain("Nothing has been sent.");
      // A later cloud read that writes all its rows cannot bring the claim back: the ledger still lacks the first approval's send.
      silentFailOn = null;
      setOnLine(true);
      fireEvent.click(screen.getByRole("button", { name: "Retry" }));
      await screen.findByRole("region", { name: READ_CONSENT });
      send();
      expect(await screen.findByRole("heading", { name: "H.R. 1" })).toBeTruthy();
      expect(claims()).not.toContain("Sent from this page");
      expect(claims()).not.toContain("Nothing has been sent.");
    });

    it("a call the door refused sent nothing, so the article keeps its claim", async () => {
      await openCloud();
      const release = holdRead();
      send();
      await screen.findByText(CLOUD_LOADING);
      await setStored({ aiMode: "device-only" });
      await act(async () => release());
      expect(await screen.findByRole("heading", { name: CANNOT_RUN })).toBeTruthy();
      expect(calls).toEqual([{ method: "checkCandidates", approval: "approval-1" }]); // asked, and refused at the door
      await setStored({ aiMode: "device-first" });
      fireEvent.click(await screen.findByRole("button", { name: "Continue with cloud" }));
      await screen.findByRole("region", { name: READ_CONSENT });
      send();
      expect(await screen.findByRole("heading", { name: "H.R. 1" })).toBeTruthy();
      expect(footer().textContent).toContain(CLOUD_FOOTER);
    });
  });

  describe("Fix 4: every sentence that says nothing was sent reads the article's rows", () => {
    const MORE = "The cloud model needs a connection, and the on-device model is not ready on this computer. Nothing more has been sent.";
    beforeEach(() => vi.spyOn(console, "error").mockImplementation(() => {}));

    it("the no-number prompt after a cloud related search sent the article's text: no 'Nothing has left your device.'", async () => {
      tabShows(NO_NUMBER_STORY);
      searchWrites();
      await openNoNumber();
      fireEvent.click(screen.getByRole("button", { name: "Look for related bills" }));
      expect(screen.queryByText(/Nothing has left your device/)).toBeNull(); // the consent card is on screen
      await screen.findByRole("region", { name: RELATED_CONSENT });
      send();
      expect(await screen.findByRole("heading", { name: "No pending legislation found for this story" })).toBeTruthy();
      fireEvent.click(screen.getByRole("button", { name: "Use cloud for this article" }));
      // M5: no bill number, so no read card: straight back to the prompt for this article.
      expect(await screen.findByRole("button", { name: "Look for related bills" })).toBeTruthy();
      expect(consentCard()).toBeNull();
      expect(footer().textContent).toContain(APPROVED);
      expect(screen.queryByText(/Nothing has left your device/)).toBeNull();
      expect(screen.getByText("Sidebar read this story on your device and found no bill cited by number. The privacy ledger shows what was sent.")).toBeTruthy();
    });

    it("the no-model card after a cloud read sent text and the cloud was then switched off: no 'Nothing has been sent.'", async () => {
      failOn = "checkTitleFits"; // the candidate call went out and wrote its row
      await openCloud();
      send();
      expect(await screen.findByRole("heading", { name: "The cloud read did not finish" })).toBeTruthy();
      fireEvent.click(within(screen.getByRole("contentinfo")).getByRole("button", { name: "Settings" }));
      fireEvent.click(screen.getByRole("radio", { name: "On-device only" }));
      expect(await screen.findByRole("heading", { name: CANNOT_RUN })).toBeTruthy();
      expect(screen.getByText(/Sidebar is set to On-device only, so it will not use the cloud\./)).toBeTruthy();
      expect(screen.queryByText(/Nothing has been sent/)).toBeNull();
    });

    it("the no-model card of a panel that has sent nothing still says 'Nothing has been sent.'", async () => {
      store = { aiMode: "device-only" };
      render(<App />);
      expect(await screen.findByText(/Sidebar is set to On-device only/)).toBeTruthy();
      expect(screen.getByText("Nothing has been sent.")).toBeTruthy();
    });

    it("offline at Send for an article whose bill number was looked up on the device earlier: 'Nothing more has been sent.'", async () => {
      vi.mocked(ai.getModelStatus).mockResolvedValue("available" as never);
      // The model goes away for good in the middle of the first read, after the lookup.
      vi.mocked(ai.checkTitleFits).mockRejectedValueOnce(Object.assign(new ai.OnDeviceUnavailableError("unavailable"), { status: "unavailable" }) as never);
      await readArticle();
      fireEvent.click(await screen.findByRole("button", { name: "Continue with cloud" }));
      await screen.findByRole("region", { name: READ_CONSENT });
      expect(fb.lookupBill).toHaveBeenCalledTimes(1);
      setOnLine(false);
      send();
      expect(await screen.findByRole("heading", { name: "You are offline" })).toBeTruthy();
      expect(footer().textContent).toContain(BILL_ONLY);
      expect(screen.getByText(MORE)).toBeTruthy();
    });
  });

  // Structure: work for an article can send only with the tools the helper hands it, and only the helper writes the rows.
  it("only the article-work helper holds what can send for an article, reads the panel's ledger rows, and writes an article's rows", () => {
    const HELPER = "panel/articleWork.ts";
    const src = join(__dirname, "..", "src");
    const panel = (readdirSync(join(src, "panel")) as string[]).filter((f) => /\.(ts|tsx)$/.test(f)).map((f) => `panel/${f}`);
    const matching = (pattern: RegExp) => panel.filter((f) => pattern.test(readFileSync(join(src, f), "utf8"))).sort();
    expect(panel.length).toBeGreaterThan(10);
    // The store's writers are called in one file (articleRows.ts is where they are defined).
    expect(matching(/\b(?:startArticle|mergeArticle|refreshArticle)\(/)).toEqual(["panel/articleRows.ts", HELPER]);
    // The model calls and the two requests that carry a bill number or search words are imported by the helper alone,
    // so App.tsx can only reach them inside runForArticle.
    expect(matching(/import\s*\{[^}]*\b(?:cloudReader|checkCandidates|checkTitleFits|findIssues|judgeRelatedMany|lookupBill|searchRelated)\b[^}]*\}\s*from/)).toEqual([HELPER]);
    expect(matching(/ledger\s*\.\s*mine\(/)).toEqual([HELPER]);
    // And App.tsx runs the two pipelines nowhere else: each call sits in a runForArticle callback and takes its tools.
    const app = readFileSync(join(src, "panel/App.tsx"), "utf8");
    expect(app.match(/runForArticle\(/g)).toHaveLength(3); // the read, the related search, offline at Send
    expect(app.match(/\b(?:runPipeline|findRelated)\([^)]*\.\.\.tools\b/g)).toHaveLength(2);
    expect(app.match(/\b(?:runPipeline|findRelated)\(/g)).toHaveLength(2);
    expect(app).not.toMatch(/setArticles|useState<ArticleRows>/);
  });

  it("only the consent card mints approvals: approveCloudStep appears in no other file under apps/extension/src", () => {
    const src = join(__dirname, "..", "src");
    const files = (readdirSync(src, { recursive: true }) as string[]).filter((f) => /\.(ts|tsx)$/.test(f));
    const users = files.filter((f) => readFileSync(join(src, f), "utf8").includes("approveCloudStep")).map((f) => f.split("\\").join("/"));
    expect(files.length).toBeGreaterThan(10);
    expect(users).toEqual(["panel/ArticleCloudConsent.tsx"]);
  });
});
