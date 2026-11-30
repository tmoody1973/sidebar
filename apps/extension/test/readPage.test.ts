import { afterEach, describe, expect, it, vi } from "vitest";
import { activeTabUrl, readActivePage } from "../src/panel/readPage";

// The article's key is its URL (articleRows.ts), so readActivePage hands over a page only together with its URL.
const PAGE = { title: "House passes budget bill", text: "The House passed H.R. 1 on Thursday." };
const stubChrome = (tab: { id?: number; url?: string } | undefined, result: unknown = PAGE, documentId?: string) => {
  const executeScript = vi.fn(async () => [{ result, documentId }]);
  (globalThis as Record<string, unknown>).chrome = { tabs: { query: vi.fn(async () => (tab ? [tab] : [])) }, scripting: { executeScript } };
  return executeScript;
};
afterEach(() => {
  delete (globalThis as Record<string, unknown>).chrome;
});

describe("readActivePage", () => {
  it("returns the page's text together with the tab's URL", async () => {
    stubChrome({ id: 7, url: "https://news.example.com/house-budget#top" });
    await expect(readActivePage()).resolves.toEqual({ ...PAGE, url: "https://news.example.com/house-budget#top" });
  });

  it("uses the URL of the document that supplied the text, when the tab moved on between the two steps", async () => {
    stubChrome({ id: 7, url: "https://news.example.com/story-a" }, { ...PAGE, url: "https://news.example.com/story-b" });
    await expect(readActivePage()).resolves.toEqual({ ...PAGE, url: "https://news.example.com/story-b" });
  });

  it("returns the tab and the document the text came from, so highlights go to that document only", async () => {
    stubChrome({ id: 7, url: "https://news.example.com/a" }, PAGE, "DOC-1");
    await expect(readActivePage()).resolves.toMatchObject({ target: { tabId: 7, documentId: "DOC-1" } });
    stubChrome({ id: 7, url: "https://news.example.com/a" }, PAGE);
    expect(await readActivePage()).not.toHaveProperty("target");
  });

  it("does not read a tab that has no URL: the article could not be told apart from another", async () => {
    for (const url of [undefined, ""]) {
      const executeScript = stubChrome({ id: 7, url });
      await expect(readActivePage()).rejects.toThrow("The active tab has no URL");
      expect(executeScript).not.toHaveBeenCalled();
    }
  });

  it("still refuses when there is no active tab or the page returns nothing", async () => {
    stubChrome(undefined);
    await expect(readActivePage()).rejects.toThrow("No active tab");
    stubChrome({ id: 7, url: "https://news.example.com/a" }, null);
    await expect(readActivePage()).rejects.toThrow("The page returned nothing to read");
  });
});

describe("activeTabUrl", () => {
  it("gives the front tab's URL without reading the page, or null", async () => {
    const executeScript = stubChrome({ id: 7, url: "https://news.example.com/a#x" });
    await expect(activeTabUrl()).resolves.toBe("https://news.example.com/a#x");
    expect(executeScript).not.toHaveBeenCalled();
    stubChrome(undefined);
    await expect(activeTabUrl()).resolves.toBeNull();
  });
});
