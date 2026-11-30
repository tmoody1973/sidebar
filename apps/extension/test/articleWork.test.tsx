// @vitest-environment jsdom
// The helper every piece of work for an article runs through (articleWork.ts), tested on its own: the real row store and a
// real ledger; mocks only at the module boundaries (the model calls and the two server requests).
import { act, cleanup, render, renderHook } from "@testing-library/react";
import { useEffect, useState } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createLedger, lookupSent, memoryStore, type LedgerRow } from "@sidebar/core";

const hoisted = vi.hoisted(() => ({ ledger: null as unknown as ReturnType<typeof createLedger> }));
vi.mock("@sidebar/ai", () => ({
  checkCandidates: vi.fn(), checkTitleFits: vi.fn(), findIssues: vi.fn(), judgeRelatedMany: vi.fn(), cloudReader: vi.fn(),
  CloudNotApprovedError: class extends Error {},
}));
vi.mock("../src/firebase", () => ({
  get ledger() {
    return hoisted.ledger;
  },
  lookupBill: vi.fn(), searchRelated: vi.fn(async () => []),
}));

const ai = await import("@sidebar/ai");
const fb = await import("../src/firebase");
const { useArticleWork } = await import("../src/panel/articleWork");

const A = "https://news.example.com/a";
const APPROVAL = Object.freeze({ id: "approval-1", step: "read" as const });
const sendLookup = () => hoisted.ledger.append({ task: "Fetch official record", where: "lookup", door: "none", sent: lookupSent("H.R. 1, 119th Congress", "Congress.gov") });
const sendToCloud = () => hoisted.ledger.append({ task: "Cloud call", where: "cloud", door: "private", group: APPROVAL.id, sent: "Part of the approved cloud step." });
const ids = (rows: readonly LedgerRow[] | null) => rows?.map((r) => r.task) ?? null;
// A cloud reader whose every method does `call` (the door: send, then write the row, or refuse).
const cloudDoes = (call: () => Promise<unknown>) =>
  vi.mocked(ai.cloudReader).mockReturnValue({ checkCandidates: call, checkTitleFits: call, findIssues: call, judgeRelatedMany: call } as never);
const hook = () => renderHook(() => useArticleWork()).result;
const run = async <T,>(result: ReturnType<typeof hook>, approval: typeof APPROVAL | undefined, work: Parameters<ReturnType<typeof useArticleWork>["runForArticle"]>[2]) => {
  let outcome: unknown;
  await act(async () => {
    outcome = await result.current.runForArticle(A, approval, work as never).catch((error: unknown) => error);
  });
  return outcome as T;
};

beforeEach(() => {
  hoisted.ledger = createLedger(memoryStore());
  vi.spyOn(console, "error").mockImplementation(() => {});
});
afterEach(() => {
  cleanup();
  vi.clearAllMocks();
  vi.restoreAllMocks();
});

describe("runForArticle records what the work sent, however the work ends", () => {
  it("the work returns: its rows are recorded and its result is handed back", async () => {
    const result = hook();
    expect(result.current.rowsOf(A)).toBeNull(); // an article nothing was done for: no claim
    expect(await run(result, undefined, async () => (await sendLookup(), "found"))).toBe("found");
    expect(ids(result.current.rowsOf(A))).toEqual(["Fetch official record"]);
  });

  it("the work throws after it sent something: the rows are recorded, and the same error goes on to the caller", async () => {
    const result = hook();
    const boom = new Error("the model stopped answering");
    const outcome = await run(result, undefined, async () => {
      await sendLookup();
      throw boom;
    });
    expect(outcome).toBe(boom);
    expect(ids(result.current.rowsOf(A))).toEqual(["Fetch official record"]);
  });

  it("work that sends nothing leaves a known, empty entry; a second run keeps what the first one recorded", async () => {
    const result = hook();
    await run(result, undefined, async () => {});
    expect(result.current.rowsOf(A)).toEqual([]);
    await run(result, undefined, async () => void (await sendLookup()));
    await run(result, undefined, async () => {});
    expect(ids(result.current.rowsOf(A))).toEqual(["Fetch official record"]);
  });

  it("the caller hears of the result only after the rows are in: no render shows the outcome ahead of its rows", async () => {
    // Like chrome.storage, this ledger takes real time to read, so a result handed back early would be drawn before its rows.
    const store = memoryStore();
    hoisted.ledger = createLedger({ read: () => new Promise((resolve) => setTimeout(() => void store.read().then(resolve), 5)), write: store.write });
    const seen: { shown: boolean; rows: readonly LedgerRow[] | null }[] = [];
    function Probe() {
      const work = useArticleWork();
      const [shown, setShown] = useState(false);
      seen.push({ shown, rows: work.rowsOf(A) });
      useEffect(() => {
        void work.runForArticle(A, undefined, async () => void (await sendLookup())).then(() => setShown(true));
      }, []); // once
      return null;
    }
    render(<Probe />);
    await vi.waitFor(() => expect(seen.at(-1)!.shown).toBe(true));
    expect(seen.filter((s) => s.shown).every((s) => s.rows?.length === 1)).toBe(true);
  });

  it("the ledger cannot be read afterwards: no claim, for work on the device and in the cloud alike", async () => {
    for (const approval of [undefined, APPROVAL]) {
      cloudDoes(sendToCloud);
      const result = hook();
      await run(result, undefined, async () => void (await sendLookup()));
      expect(result.current.rowsOf(A)).not.toBeNull();
      vi.spyOn(hoisted.ledger, "mine").mockRejectedValueOnce(new Error("storage unavailable"));
      await run(result, approval, async () => {});
      expect(result.current.rowsOf(A)).toBeNull();
      await run(result, undefined, async () => {}); // readable again: rebuilt from the article's first start
      expect(ids(result.current.rowsOf(A))).toEqual(["Fetch official record"]);
    }
  });
});

describe("the tools: what work can send with", () => {
  it("without an approval they are the on-device model calls; nothing is created for the cloud", async () => {
    const result = hook();
    await run(result, undefined, async (tools) => {
      await tools.checkCandidates({ items: [] });
      await tools.searchRelated({ jurisdiction: "wi", keywords: ["rent"], memberIds: [], withSource: true });
    });
    expect(ai.checkCandidates).toHaveBeenCalledTimes(1);
    expect(ai.cloudReader).not.toHaveBeenCalled();
    expect(fb.searchRelated).toHaveBeenCalledWith({ jurisdiction: "wi", keywords: ["rent"], memberIds: [], withSource: true }); // words chosen on the device
  });

  it("with an approval the model calls go through that approval's cloud reader, and the search row says the cloud chose the words", async () => {
    cloudDoes(sendToCloud);
    const result = hook();
    await run(result, APPROVAL, async (tools) => {
      await tools.findIssues({ headline: "h", text: "t" });
      await tools.searchRelated({ jurisdiction: "wi", keywords: ["rent"], memberIds: [], withSource: true });
    });
    expect(ai.cloudReader).toHaveBeenCalledWith(APPROVAL);
    expect(ai.findIssues).not.toHaveBeenCalled();
    expect(fb.searchRelated).toHaveBeenCalledWith({ jurisdiction: "wi", keywords: ["rent"], memberIds: [], withSource: true, chosenBy: "cloud" });
    expect(ids(result.current.rowsOf(A))).toEqual(["Cloud call"]);
  });
});

describe("an approved cloud step must leave a row of its approval in the ledger", () => {
  it("a call was made and no row was written (the model failed and so did the ledger write): no claim", async () => {
    cloudDoes(async () => {
      throw new Error("model error, and the ledger write failed");
    });
    const result = hook();
    await run(result, APPROVAL, (tools) => tools.checkCandidates({ items: [] }));
    expect(result.current.rowsOf(A)).toBeNull();
    await run(result, undefined, async () => void (await sendLookup())); // later work that goes well does not bring the claim back
    expect(result.current.rowsOf(A)).toBeNull();
  });

  it("a call that is still on its way when the work ends counts as made", async () => {
    cloudDoes(() => new Promise(() => {}));
    const result = hook();
    await run(result, APPROVAL, async (tools) => void tools.checkCandidates({ items: [] }));
    expect(result.current.rowsOf(A)).toBeNull();
  });

  it("a call the door refused sent nothing: the article keeps its claim", async () => {
    cloudDoes(async () => {
      throw new ai.CloudNotApprovedError();
    });
    const result = hook();
    const outcome = await run(result, APPROVAL, (tools) => tools.checkCandidates({ items: [] }));
    expect(outcome).toBeInstanceOf(ai.CloudNotApprovedError);
    expect(result.current.rowsOf(A)).toEqual([]);
  });

  it("an approval that was never used needs no row", async () => {
    cloudDoes(sendToCloud);
    const result = hook();
    await run(result, APPROVAL, async () => void (await sendLookup()));
    expect(ids(result.current.rowsOf(A))).toEqual(["Fetch official record"]);
  });
});

describe("a card summary that settled, and the panel as a whole", () => {
  const summary = () => hoisted.ledger.append({ task: "Summarize official text", where: "cloud", door: "public", sent: "Public bill summary text" });

  it("summarySettled adds the public row written since the article's first start; an unreadable ledger leaves no claim", async () => {
    const result = hook();
    await run(result, undefined, async () => void (await sendLookup()));
    await summary();
    await act(() => result.current.summarySettled(A));
    expect(ids(result.current.rowsOf(A))).toEqual(["Fetch official record", "Summarize official text"]);
    vi.spyOn(hoisted.ledger, "mine").mockRejectedValueOnce(new Error("storage unavailable"));
    await act(() => result.current.summarySettled(A));
    expect(result.current.rowsOf(A)).toBeNull();
  });

  it("sentNothing: true until any article has sent something or is not known", async () => {
    const result = hook();
    expect(result.current.sentNothing).toBe(true);
    await run(result, undefined, async () => {});
    expect(result.current.sentNothing).toBe(true);
    await act(async () => void (await result.current.runForArticle("https://news.example.com/b", undefined, async () => void (await sendLookup()))));
    expect(result.current.sentNothing).toBe(false);
  });
});
