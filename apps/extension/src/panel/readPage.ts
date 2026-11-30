import { extractPage } from "./extractPage";
import type { Page } from "./pipeline";

// The URL of the tab in front, without reading the page (null when Chrome gives none).
export async function activeTabUrl(): Promise<string | null> {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  return tab?.url ?? null;
}

// Reads the open tab's text inside the browser. Needs `tabs` + host permissions:
// activeTab does not work from a side-panel button (chrome-extensions skill, rule 12).
// url: the article's key in the panel (what was sent is kept per URL, articleRows.ts) and its name on the consent card
// when it has no title; nothing sends it. A page is handed over only with its URL: Chrome fills tab.url for every page
// this extension can read ("tabs" and host permissions, manifest.json), and a tab without one is not read at all.
export async function readActivePage(): Promise<Page & { url: string }> {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (tab?.id === undefined) throw new Error("No active tab");
  const { url } = tab;
  if (!url) throw new Error("The active tab has no URL");
  // Read the text that is already on screen; do not wait for ads and trackers to finish loading.
  const [injection] = await chrome.scripting.executeScript({ target: { tabId: tab.id }, func: extractPage, injectImmediately: true });
  const page = injection?.result as Page | undefined;
  if (!page) throw new Error("The page returned nothing to read");
  // The address of the document the text came from (extractPage), so a tab that navigated between the query above and
  // the injection is never recorded under the page it left. The tab's own URL is the fallback.
  // documentId names this exact document: highlights are painted into it and never into a page the tab moves on to.
  const target = injection?.documentId ? { tabId: tab.id, documentId: injection.documentId } : undefined;
  return { ...page, url: page.url || url, ...(target ? { target } : {}) };
}
