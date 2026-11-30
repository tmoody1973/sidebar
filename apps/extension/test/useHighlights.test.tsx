// @vitest-environment jsdom
import { act, cleanup, renderHook, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { clearHighlights, showHighlights } from "../src/highlightTab";
import { ZERO_COUNTS } from "../src/page/types";
import type { View } from "../src/panel/App";
import { useHighlights } from "../src/panel/useHighlights";

vi.mock("../src/highlightTab", () => ({ showHighlights: vi.fn(), clearHighlights: vi.fn(async () => undefined) }));

const TEXT = "Supporters of H.R. 1234 said it would pass.";
const card = { kind: "card", mention: "H.R. 1234", record: { sponsor: null } };
const done = (over: Record<string, unknown> = {}, cards: unknown[] = [card]): View =>
  ({
    kind: "done", article: "a", relatedVia: "device", places: [], saved: new Set(), via: "device", related: null,
    result: { state: "results", cards, dropped: 0 },
    page: { title: "t", text: TEXT, url: "https://news.test/a", scope: "article", target: { tabId: 7, documentId: "D1" } },
    ...over,
  }) as unknown as View;
const PAINTED = { counts: { ...ZERO_COUNTS, bill: 1 }, ms: 2 };

type Listener = (...args: unknown[]) => void;
let onUpdated: Listener[];
let onRemoved: Listener[];
let portDisconnect: Listener[];
let connect: ReturnType<typeof vi.fn>;
let sessionSet: ReturnType<typeof vi.fn>;
let sessionRemove: ReturnType<typeof vi.fn>;

beforeEach(() => {
  onUpdated = [];
  onRemoved = [];
  portDisconnect = [];
  connect = vi.fn(() => ({ onDisconnect: { addListener: (l: Listener) => portDisconnect.push(l) }, disconnect: vi.fn() }));
  sessionSet = vi.fn(async () => undefined);
  sessionRemove = vi.fn(async () => undefined);
  (globalThis as Record<string, unknown>).chrome = {
    tabs: { onUpdated: { addListener: (l: Listener) => onUpdated.push(l), removeListener: vi.fn() }, onRemoved: { addListener: (l: Listener) => onRemoved.push(l), removeListener: vi.fn() } },
    runtime: { connect },
    storage: { session: { set: sessionSet, remove: sessionRemove } },
  };
  vi.mocked(showHighlights).mockResolvedValue(PAINTED);
  vi.mocked(clearHighlights).mockClear();
  vi.mocked(showHighlights).mockClear();
});
afterEach(() => {
  cleanup();
  delete (globalThis as Record<string, unknown>).chrome;
});

describe("useHighlights", () => {
  it("a done view with a card paints once, with the page's target and the items, and returns the counts", async () => {
    const { result } = renderHook(({ view }) => useHighlights(view), { initialProps: { view: done() } });
    await waitFor(() => expect(result.current).toEqual(PAINTED.counts));
    expect(showHighlights).toHaveBeenCalledTimes(1);
    expect(showHighlights).toHaveBeenCalledWith({ tabId: 7, documentId: "D1" }, [{ kind: "bill", text: "H.R. 1234" }]);
    const key = Object.keys(sessionSet.mock.calls[0]![0] as object)[0]!;
    expect(key).toMatch(/^highlightTarget:[\w-]+$/);
    expect(connect).toHaveBeenCalledWith({ name: `sidebar-panel:${key.split(":")[1]}` });
    expect(sessionSet).toHaveBeenCalledWith({ [key]: { tabId: 7, documentId: "D1" } });
  });

  it("the same items on re-render do not repaint", async () => {
    const { result, rerender } = renderHook(({ view }) => useHighlights(view), { initialProps: { view: done() } });
    await waitFor(() => expect(result.current.bill).toBe(1));
    rerender({ view: done() });
    rerender({ view: done({ saved: new Set(["x"]) }) });
    expect(showHighlights).toHaveBeenCalledTimes(1);
  });

  it("a new Read clears the old target before anything else, and the counts drop to zero", async () => {
    const { result, rerender } = renderHook(({ view }) => useHighlights(view), { initialProps: { view: done() } });
    await waitFor(() => expect(result.current.bill).toBe(1));
    rerender({ view: { kind: "reading", via: "device" } as View });
    await waitFor(() => expect(result.current).toEqual(ZERO_COUNTS));
    expect(clearHighlights).toHaveBeenCalledWith({ tabId: 7, documentId: "D1" });
    expect(sessionRemove).toHaveBeenCalledWith(expect.stringMatching(/^highlightTarget:/));
  });

  it("clears the marks and the legend whenever the view leaves done (idle, failed)", async () => {
    for (const next of [{ kind: "idle" }, { kind: "failed", message: "x" }]) {
      const { result, rerender } = renderHook(({ view }) => useHighlights(view), { initialProps: { view: done() } });
      await waitFor(() => expect(result.current.bill).toBe(1));
      rerender({ view: next as View });
      await waitFor(() => expect(result.current).toEqual(ZERO_COUNTS));
      expect(clearHighlights).toHaveBeenCalledWith({ tabId: 7, documentId: "D1" });
      cleanup();
    }
  });

  it("records the tab BEFORE painting, so a panel that closes mid-paint still gets cleaned up", async () => {
    let release: (v: typeof PAINTED) => void = () => undefined;
    vi.mocked(showHighlights).mockImplementation(() => new Promise((r) => (release = r)));
    const { result } = renderHook(({ view }) => useHighlights(view), { initialProps: { view: done() } });
    await waitFor(() => expect(sessionSet).toHaveBeenCalled());
    expect(result.current).toEqual(ZERO_COUNTS);
    release(PAINTED);
    await waitFor(() => expect(result.current.bill).toBe(1));
  });

  it("a read of another tab clears the first tab", async () => {
    const { result, rerender } = renderHook(({ view }) => useHighlights(view), { initialProps: { view: done() } });
    await waitFor(() => expect(result.current.bill).toBe(1));
    const other = done({ page: { title: "t", text: TEXT, url: "https://news.test/b", scope: "article", target: { tabId: 9, documentId: "D2" } } });
    rerender({ view: other });
    await waitFor(() => expect(showHighlights).toHaveBeenCalledTimes(2));
    expect(clearHighlights).toHaveBeenCalledWith({ tabId: 7, documentId: "D1" });
  });

  it('scope "selection", a page with no target, or no items paint nothing', async () => {
    const sel = done({ page: { title: "t", text: TEXT, url: "u", scope: "selection", target: { tabId: 7, documentId: "D1" } } });
    const noTarget = done({ page: { title: "t", text: TEXT, url: "u", scope: "article" } });
    const noItems = done({}, [{ kind: "lookup-error", billId: "x", label: "H.R. 1234" }]);
    for (const view of [sel, noTarget, noItems]) {
      const { result } = renderHook(() => useHighlights(view));
      await act(async () => undefined);
      expect(result.current).toEqual(ZERO_COUNTS);
    }
    expect(showHighlights).not.toHaveBeenCalled();
  });

  it("when the target tab navigates, it clears and returns zero counts; another tab changes nothing", async () => {
    const { result } = renderHook(({ view }) => useHighlights(view), { initialProps: { view: done() } });
    await waitFor(() => expect(result.current.bill).toBe(1));
    act(() => onUpdated.forEach((l) => l(99, { url: "https://news.test/other" })));
    expect(result.current.bill).toBe(1);
    act(() => onUpdated.forEach((l) => l(7, { title: "same page, new title" })));
    expect(result.current.bill).toBe(1);
    act(() => onUpdated.forEach((l) => l(7, { url: "https://news.test/next" })));
    await waitFor(() => expect(result.current).toEqual(ZERO_COUNTS));
    expect(sessionRemove).toHaveBeenCalledWith(expect.stringMatching(/^highlightTarget:/));
  });

  it("when the target tab is closed, the counts drop to zero", async () => {
    const { result } = renderHook(({ view }) => useHighlights(view), { initialProps: { view: done() } });
    await waitFor(() => expect(result.current.bill).toBe(1));
    act(() => onRemoved.forEach((l) => l(99)));
    expect(result.current.bill).toBe(1);
    act(() => onRemoved.forEach((l) => l(7)));
    await waitFor(() => expect(result.current).toEqual(ZERO_COUNTS));
  });

  it("opens the 'sidebar-panel' port and reconnects when it disconnects", () => {
    renderHook(() => useHighlights({ kind: "idle" }));
    expect(connect).toHaveBeenCalledWith({ name: expect.stringMatching(/^sidebar-panel:[\w-]+$/) });
    act(() => portDisconnect[0]!());
    expect(connect).toHaveBeenCalledTimes(2);
  });

  it("does not throw in a browser stand-in with no tab events, port or session storage, and still paints", async () => {
    (globalThis as Record<string, unknown>).chrome = {};
    const { result } = renderHook(() => useHighlights(done()));
    await waitFor(() => expect(result.current.bill).toBe(1));
  });
});
