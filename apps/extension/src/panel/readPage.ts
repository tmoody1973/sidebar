import { extractPage } from "./extractPage";
import type { Page } from "./pipeline";

// Reads the open tab's text inside the browser. Needs `tabs` + host permissions:
// activeTab does not work from a side-panel button (chrome-extensions skill, rule 12).
// url: only to name the page on the consent card when it has no title; nothing sends it.
export async function readActivePage(): Promise<Page & { url?: string }> {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (tab?.id === undefined) throw new Error("No active tab");
  // Read the text that is already on screen; do not wait for ads and trackers to finish loading.
  const [injection] = await chrome.scripting.executeScript({ target: { tabId: tab.id }, func: extractPage, injectImmediately: true });
  const page = injection?.result as Page | undefined;
  if (!page) throw new Error("The page returned nothing to read");
  return { ...page, url: tab.url };
}
