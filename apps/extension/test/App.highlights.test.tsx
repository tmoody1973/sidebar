// @vitest-environment jsdom
// The real App with the browser-side painting mocked: the legend shows only for marks that were actually painted.
import { cleanup, configure, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createLedger, fromCongressGov, lookupSent, memoryStore, type BillRecord } from "@sidebar/core";
import { fixture } from "../../../packages/core/test/load";
import { ZERO_COUNTS } from "../src/page/types";

configure({ asyncUtilTimeout: 5000 });

const hoisted = vi.hoisted(() => ({ ledger: null as unknown as ReturnType<typeof createLedger> }));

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
  lookupBill: vi.fn(), openOnTheWeb: vi.fn(), searchRelated: vi.fn(), startFirebase: vi.fn(async () => {}),
}));
vi.mock("../src/panel/readPage", () => ({ readActivePage: vi.fn(), activeTabUrl: vi.fn() }));
vi.mock("../src/highlightTab", () => ({ showHighlights: vi.fn(), clearHighlights: vi.fn(async () => undefined) }));
vi.mock("@sidebar/ui", async (importOriginal) => ({ ...(await importOriginal<typeof import("@sidebar/ui")>()), listDocket: vi.fn(async () => []) }));

const ai = await import("@sidebar/ai");
const fb = await import("../src/firebase");
const { activeTabUrl, readActivePage } = await import("../src/panel/readPage");
const { showHighlights } = await import("../src/highlightTab");
const { App } = await import("../src/panel/App");

const NOW = new Date("2025-07-10T12:00:00Z");
const hr1 = (): BillRecord => ({
  ...fromCongressGov(fixture("congress-hr1.json"), fixture("congress-hr1-actions.json"), fixture("congress-hr1-summaries.json"), fixture("congress-hr1-cosponsors.json"), NOW, fixture("congress-hr1-titles.json")),
  summaryText: null,
});
const pad = (s: string) => `${s} ${"The story continues with more reporting on the debate in Washington. ".repeat(4)}`;
const STORY = {
  title: "House passes budget bill", text: pad("The House passed H.R. 1 on Thursday after a long night of votes."), published: "2025-07-04T10:00:00Z",
  url: "https://news.example.com/house-budget", scope: "article" as const, target: { tabId: 7, documentId: "D1" },
};
const LEGEND = "Blue underline: a bill number or lawmaker Sidebar found in this article";

beforeEach(() => {
  hoisted.ledger = createLedger(memoryStore());
  Object.defineProperty(navigator, "onLine", { value: true, configurable: true });
  vi.mocked(ai.getModelStatus).mockResolvedValue("available" as never);
  vi.mocked(ai.warmUp).mockResolvedValue(undefined as never);
  vi.mocked(ai.checkCandidates).mockImplementation((async ({ items }: { items: unknown[] }) => items.map(() => ({ isBill: true, jurisdiction: "US" }))) as never);
  vi.mocked(ai.checkTitleFits).mockImplementation((async (items: unknown[]) => items.map(() => ({ fit: "fits", votes: { agree: 2, asked: 2 } }))) as never);
  vi.mocked(activeTabUrl).mockImplementation(async () => STORY.url);
  vi.mocked(readActivePage).mockImplementation(async () => ({ ...STORY }));
  vi.mocked(fb.lookupBill).mockImplementation(async () => {
    await hoisted.ledger.append({ task: "Fetch official record", where: "lookup", door: "none", sent: lookupSent("H.R. 1, 119th Congress", "Congress.gov") });
    return hr1();
  });
  (globalThis as Record<string, unknown>).chrome = { tabs: { create: vi.fn() }, runtime: { getURL: (p: string) => p }, storage: { local: { get: async () => ({}) } } };
});
afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

async function readArticle() {
  render(<App />);
  fireEvent.click(await screen.findByRole("button", { name: "Read this article" }));
  await screen.findByRole("heading", { name: "H.R. 1" });
}

describe("App: the highlight legend", () => {
  it("appears above the footer after a read whose paint counted a bill, and the page was told only the number", async () => {
    vi.mocked(showHighlights).mockResolvedValue({ counts: { ...ZERO_COUNTS, bill: 1 }, ms: 4 });
    await readArticle();
    const legend = await screen.findByText(LEGEND);
    const footer = screen.getByRole("button", { name: "View privacy ledger" }).parentElement!;
    expect(legend.compareDocumentPosition(footer) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(vi.mocked(showHighlights).mock.calls[0]![0]).toEqual({ tabId: 7, documentId: "D1" });
    expect(vi.mocked(showHighlights).mock.calls[0]![1]).toEqual([{ kind: "bill", text: "H.R. 1" }]);
  });

  it("is absent when painting found nothing visible or failed", async () => {
    vi.mocked(showHighlights).mockResolvedValue({ counts: { ...ZERO_COUNTS }, ms: 0 });
    await readArticle();
    await vi.waitFor(() => expect(showHighlights).toHaveBeenCalled());
    expect(screen.queryByText(LEGEND)).toBeNull();
  });
});
