// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { contextParagraph, fromCongressGov, fromOpenStates, stageFromRecord, type BillRecord } from "@sidebar/core";
import { fixture } from "../../../packages/core/test/load";

vi.mock("@sidebar/ai", () => ({
  cloudReason: vi.fn(),
  getModelStatus: vi.fn(),
  summarizeOfficial: vi.fn(),
  summarizeOfficialHybrid: vi.fn(),
  OnDeviceUnavailableError: class extends Error {},
  TooLongError: class extends Error {},
}));

const { BillCard, LookupErrorCard } = await import("../src/panel/BillCard");

const NOW = new Date("2026-11-28T12:00:00Z");
// summaryText null: the card asks for no summary, so these tests cover only what code renders.
const hr1 = (): BillRecord => ({
  ...fromCongressGov(fixture("congress-hr1.json"), fixture("congress-hr1-actions.json"), fixture("congress-hr1-summaries.json"), fixture("congress-hr1-cosponsors.json"), NOW, fixture("congress-hr1-titles.json")),
  summaryText: null,
});
const ab300 = (): BillRecord => ({ ...fromOpenStates((fixture("openstates-wi-2025-ab300.json") as { results: unknown[] }).results[0], null, NOW), summaryText: null });
const QUOTE = "Lawmakers sent the bill to the governor on Tuesday after a long debate.";
const card = (record: BillRecord) => ({ kind: "card" as const, record, stage: stageFromRecord(record), assumed: false, votes: { agree: 2, asked: 2 }, quote: QUOTE, mention: "H.R. 1", language: "en" as const });
const show = (record: BillRecord) => render(<BillCard result={card(record)} saved={false} onSave={async () => {}} />);

const writeText = vi.fn();
beforeEach(() => {
  writeText.mockReset();
  Object.defineProperty(navigator, "clipboard", { value: { writeText }, configurable: true });
  (globalThis as Record<string, unknown>).chrome = { tabs: { create: vi.fn() }, runtime: { getURL: (p: string) => p } };
});
afterEach(cleanup);

describe("BillCard", () => {
  it("shows the latest action text under its date", () => {
    show(hr1());
    expect(screen.getByText("Became Public Law No: 119-21.")).toBeTruthy();
  });

  it("shows 'Referred to' with the committee", () => {
    show(ab300());
    expect(screen.getByText("Referred to")).toBeTruthy();
    expect(screen.getByText("Committee on Criminal Justice and Public Safety")).toBeTruthy();
  });

  it("hides the committee row when there is no referral", () => {
    show(hr1());
    expect(screen.queryByText("Referred to")).toBeNull();
  });

  it("shows the story quote under 'Found in this story'", () => {
    show(hr1());
    expect(screen.getByText("Found in this story")).toBeTruthy();
    expect(screen.getByText(QUOTE)).toBeTruthy();
  });

  it("leaves out 'Found in this story' when there is no story sentence to quote", () => {
    render(<BillCard result={{ ...card(hr1()), quote: null }} saved={false} onSave={async () => {}} />);
    expect(screen.queryByText("Found in this story")).toBeNull();
  });

  it("says a date match plainly, without claiming the story named no session (PR #6 review)", () => {
    // A stated session that did not fit can fall back to the story's date, so "the story did not say" may be false.
    render(<BillCard result={{ ...card(hr1()), assumed: true }} saved={false} onSave={async () => {}} />);
    expect(screen.getByText("Sidebar matched this bill by the story’s date. Check the official record.")).toBeTruthy();
    expect(screen.queryByText(/did not say/)).toBeNull();
  });

  it("copies the context paragraph and says so", async () => {
    writeText.mockResolvedValue(undefined);
    const record = hr1();
    show(record);
    fireEvent.click(screen.getByRole("button", { name: "Copy context" }));
    expect(writeText).toHaveBeenCalledWith(contextParagraph(record, stageFromRecord(record)));
    expect(await screen.findByText("Copied. It has only facts from the official record.")).toBeTruthy();
  });

  it("says when copying fails", async () => {
    writeText.mockRejectedValue(new DOMException("Document is not focused.", "NotAllowedError"));
    show(hr1());
    fireEvent.click(screen.getByRole("button", { name: "Copy context" }));
    expect(await screen.findByText("Could not copy. Try again.")).toBeTruthy();
  });

  it("draws the stage bar with its label", () => {
    show(hr1());
    expect(screen.getByRole("img", { name: "Stage 5 of 5: became law" })).toBeTruthy();
  });

  it("shows the cosponsor count, or Not listed", () => {
    const record = hr1();
    const { unmount } = show(record);
    expect(screen.getByText("Cosponsors").nextElementSibling?.textContent).toBe(String(record.cosponsorCount));
    unmount();
    show({ ...record, cosponsorCount: null });
    expect(screen.getByText("Cosponsors").nextElementSibling?.textContent).toBe("Not listed");
  });

  it("shows the sponsor's name only", () => {
    const record = hr1();
    show(record);
    const cell = screen.getByText("Sponsor").nextElementSibling?.textContent;
    expect(cell).toBe(record.sponsor?.name);
    expect(cell).not.toMatch(/Democrat|Republican/);
  });

  it("shows exactly one source badge", () => {
    const { unmount } = show(hr1());
    expect(screen.getAllByText(/^(On-device|Cloud|Lookup)$/).map((e) => e.textContent)).toEqual(["Lookup"]);
    unmount();
  });

  it("shows one On-device badge and no Lookup badge when a summary is present", async () => {
    const ai = await import("@sidebar/ai");
    vi.mocked(ai.getModelStatus).mockResolvedValue("available" as never);
    vi.mocked(ai.cloudReason).mockReturnValue(null as never);
    vi.mocked(ai.summarizeOfficial).mockResolvedValue({ text: "A short plain summary.", where: "on-device" } as never);
    (globalThis as Record<string, unknown>).chrome = { ...(globalThis as { chrome: object }).chrome, storage: { local: { get: async () => ({}) } } };
    show({ ...hr1(), summaryText: "Official summary text." });
    expect(await screen.findByText("A short plain summary.")).toBeTruthy();
    expect(screen.getByText("On-device")).toBeTruthy();
    expect(screen.queryByText("Lookup")).toBeNull();
  });

  it("puts Save to docket and Details in one row, with Copy context and Official record present", () => {
    show(hr1());
    const save = screen.getByRole("button", { name: "Save to docket" });
    expect(save.parentElement).toBe(screen.getByRole("button", { name: "Details" }).parentElement);
    expect(screen.getByRole("button", { name: "Copy context" })).toBeTruthy();
    expect(screen.getByRole("link", { name: "Official record" })).toBeTruthy();
  });

  it("keeps Save to docket as the only filled button, with HeroUI's own colours (hover and pressed work)", () => {
    const { container } = show(hr1());
    const filled = [...container.querySelectorAll("button")].filter((b) => b.className.includes("button--primary"));
    expect(filled.map((b) => b.textContent)).toEqual(["Save to docket"]);
    expect(filled[0]!.className).not.toMatch(/bg-\[#|text-white/);
  });

  it("sets Official record and Copy context at weight 400, Details at 500 (mockup)", () => {
    show(hr1());
    for (const el of [screen.getByRole("link", { name: "Official record" }), screen.getByRole("button", { name: "Copy context" })]) {
      expect(el.className).toContain("font-normal");
      expect(el.className).not.toContain("font-medium");
    }
    expect(screen.getByRole("button", { name: "Details" }).className).toContain("font-medium");
  });
});

describe("BillCard summary settled", () => {
  const withSummary = async (summarize: () => Promise<unknown>) => {
    const ai = await import("@sidebar/ai");
    vi.mocked(ai.getModelStatus).mockResolvedValue("available" as never);
    vi.mocked(ai.cloudReason).mockReturnValue(null as never);
    vi.mocked(ai.summarizeOfficial).mockImplementation(summarize as never);
    (globalThis as Record<string, unknown>).chrome = { ...(globalThis as { chrome: object }).chrome, storage: { local: { get: async () => ({}) } } };
    const onSummarySettled = vi.fn();
    render(<BillCard result={card({ ...hr1(), summaryText: "Official summary text." })} saved={false} onSave={async () => {}} onSummarySettled={onSummarySettled} />);
    return onSummarySettled;
  };

  it("calls onSummarySettled once after the summary resolves", async () => {
    const settled = await withSummary(async () => ({ text: "A short plain summary.", where: "on-device" }));
    expect(await screen.findByText("A short plain summary.")).toBeTruthy();
    await vi.waitFor(() => expect(settled).toHaveBeenCalledTimes(1));
    await new Promise((r) => setTimeout(r, 20));
    expect(settled).toHaveBeenCalledTimes(1);
  });

  it("calls onSummarySettled once when the summary fails", async () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    const settled = await withSummary(async () => {
      throw new Error("model crashed");
    });
    await vi.waitFor(() => expect(settled).toHaveBeenCalledTimes(1));
    error.mockRestore();
  });

  it("still calls it when the card unmounted while the request ran, and sets no state afterwards", async () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    let finish: (v: unknown) => void = () => {};
    const pending = new Promise((resolve) => (finish = resolve));
    const settled = await withSummary(() => pending);
    const ai = await import("@sidebar/ai");
    await vi.waitFor(() => expect(ai.summarizeOfficial).toHaveBeenCalled());
    cleanup(); // the card is gone, its request is still running
    finish({ text: "Too late.", where: "on-device" });
    await vi.waitFor(() => expect(settled).toHaveBeenCalledTimes(1));
    expect(screen.queryByText("Too late.")).toBeNull();
    expect(error).not.toHaveBeenCalled(); // no React warning, no logged failure
    error.mockRestore();
  });

  it("does not call it when the card asks for no summary", async () => {
    const onSummarySettled = vi.fn();
    render(<BillCard result={card(hr1())} saved={false} onSave={async () => {}} onSummarySettled={onSummarySettled} />);
    await new Promise((r) => setTimeout(r, 20));
    expect(onSummarySettled).not.toHaveBeenCalled();
  });
});

describe("LookupErrorCard", () => {
  it("names Congress.gov and links to the bill there", () => {
    const onRetry = vi.fn();
    render(<LookupErrorCard billId="us-119-hr-5408" label="H.R. 5408" onRetry={onRetry} />);
    expect(screen.getByRole("heading", { name: "Could not reach the official record" })).toBeTruthy();
    expect(screen.getByText("Sidebar found H.R. 5408 in this story, but Congress.gov did not respond. Your article was not sent anywhere.")).toBeTruthy();
    expect(screen.getByRole("link", { name: "Open Congress.gov" }).getAttribute("href")).toBe("https://www.congress.gov/bill/119th-congress/house-bill/5408");
    fireEvent.click(screen.getByRole("button", { name: "Retry" }));
    expect(onRetry).toHaveBeenCalledOnce();
  });

  it("names Open States for a Wisconsin bill and links to the Legislature site", () => {
    render(<LookupErrorCard billId="wi-2025-ab-180" label="AB 180" onRetry={() => {}} />);
    expect(screen.getByText("Sidebar found AB 180 in this story, but Open States did not respond. Your article was not sent anywhere.")).toBeTruthy();
    expect(screen.getByRole("link", { name: "Open the Wisconsin Legislature site" })).toBeTruthy();
  });

  it("has no link when the bill ID cannot be resolved to a site", () => {
    render(<LookupErrorCard billId="nonsense" label="X 1" onRetry={() => {}} />);
    expect(screen.queryByRole("link")).toBeNull();
  });
});

describe("BillCard summary and AI mode", () => {
  const run = async (stored: Record<string, unknown>) => {
    const ai = await import("@sidebar/ai");
    vi.mocked(ai.getModelStatus).mockResolvedValue("available" as never);
    vi.mocked(ai.cloudReason).mockReturnValue("too-long" as never);
    vi.mocked(ai.summarizeOfficialHybrid).mockClear().mockResolvedValue({ text: "Cloud words.", where: "cloud" } as never);
    const get = vi.fn(async () => stored);
    (globalThis as Record<string, unknown>).chrome = { ...(globalThis as { chrome: object }).chrome, storage: { local: { get } } };
    const settled = vi.fn();
    render(<BillCard result={card({ ...hr1(), summaryText: "Official summary text." })} saved={false} onSave={async () => {}} onSummarySettled={settled} />);
    await vi.waitFor(() => expect(settled).toHaveBeenCalledTimes(1)); // the summary decision has run
    return { ai, get };
  };

  it("On-device only: no cloud summary, even with consent always", async () => {
    const { ai, get } = await run({ aiMode: "device-only", cloudConsent: "always" });
    expect(get).toHaveBeenCalledWith("aiMode");
    expect(ai.summarizeOfficialHybrid).not.toHaveBeenCalled();
    expect(screen.queryByText("Cloud")).toBeNull();
    expect(screen.getByText("Lookup")).toBeTruthy();
  });

  it("On-device first with consent always does use the cloud summary", async () => {
    const { ai } = await run({ aiMode: "device-first", cloudConsent: "always" });
    expect(ai.summarizeOfficialHybrid).toHaveBeenCalledTimes(1);
  });
});
