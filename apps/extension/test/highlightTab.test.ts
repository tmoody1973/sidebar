import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { clearHighlights, showHighlights } from "../src/highlightTab";
import { ZERO_COUNTS, type HighlightItem } from "../src/page/types";

const TARGET = { tabId: 7, documentId: "DOC-1" };
const SCOPE = { tabId: 7, documentIds: ["DOC-1"] };
const ITEMS: HighlightItem[] = [{ kind: "bill", text: "H.R. 1234" }];
const PAINTED = { counts: { ...ZERO_COUNTS, bill: 1 }, ms: 3 };

const stub = (executeScript: ReturnType<typeof vi.fn>) => {
  const insertCSS = vi.fn(async () => undefined);
  const removeCSS = vi.fn(async () => undefined);
  (globalThis as Record<string, unknown>).chrome = { scripting: { executeScript, insertCSS, removeCSS } };
  return { insertCSS, removeCSS };
};

beforeEach(() => {
  vi.spyOn(console, "error").mockImplementation(() => undefined);
});
afterEach(() => {
  delete (globalThis as Record<string, unknown>).chrome;
  vi.restoreAllMocks();
});

describe("showHighlights", () => {
  it("styles, loads the script, then paints, always in the same document, and returns the paint result", async () => {
    const executeScript = vi.fn().mockResolvedValueOnce([{}]).mockResolvedValueOnce([{ result: PAINTED }]);
    const { insertCSS } = stub(executeScript);
    await expect(showHighlights(TARGET, ITEMS)).resolves.toEqual(PAINTED);
    expect(insertCSS).toHaveBeenCalledWith({ target: SCOPE, files: ["highlight.css"] });
    expect(executeScript.mock.calls[0]![0]).toEqual({ target: SCOPE, files: ["highlight.js"] });
    const paint = executeScript.mock.calls[1]![0];
    expect(paint.target).toEqual(SCOPE);
    expect(paint.args).toEqual([ITEMS]);
    expect(typeof paint.func).toBe("function");
  });

  it("the serialised paint function asks the page's script and falls back to zero counts", () => {
    const executeScript = vi.fn().mockResolvedValue([{ result: PAINTED }]);
    stub(executeScript);
    return showHighlights(TARGET, ITEMS).then(() => {
      const { func } = executeScript.mock.calls[1]![0] as { func: (items: HighlightItem[]) => unknown };
      (globalThis as Record<string, unknown>).sidebarHighlight = { paint: () => PAINTED };
      expect(func(ITEMS)).toBe(PAINTED);
      delete (globalThis as Record<string, unknown>).sidebarHighlight;
      expect(func(ITEMS)).toEqual({ counts: ZERO_COUNTS, ms: 0 });
    });
  });

  it("any rejection gives zero counts and one console.error", async () => {
    stub(vi.fn().mockRejectedValue(new Error("Frame with ID 0 was removed.")));
    await expect(showHighlights(TARGET, ITEMS)).resolves.toEqual({ counts: ZERO_COUNTS, ms: 0 });
    expect(console.error).toHaveBeenCalledTimes(1);
  });

  it("a paint that returns nothing counts as zero", async () => {
    stub(vi.fn().mockResolvedValue([{}]));
    await expect(showHighlights(TARGET, ITEMS)).resolves.toEqual({ counts: ZERO_COUNTS, ms: 0 });
  });
});

describe("clearHighlights", () => {
  it("clears the marks, then removes the style, in the same document", async () => {
    const executeScript = vi.fn().mockResolvedValue([{}]);
    const { removeCSS } = stub(executeScript);
    await clearHighlights(TARGET);
    expect(executeScript.mock.calls[0]![0].target).toEqual(SCOPE);
    expect(removeCSS).toHaveBeenCalledWith({ target: SCOPE, files: ["highlight.css"] });
  });

  it("swallows rejections (the page may be gone already)", async () => {
    const { removeCSS } = stub(vi.fn().mockRejectedValue(new Error("gone")));
    removeCSS.mockRejectedValue(new Error("gone"));
    await expect(clearHighlights(TARGET)).resolves.toBeUndefined();
  });
});
