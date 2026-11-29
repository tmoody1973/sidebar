import { extractPage } from "./extractPage";
import type { Page } from "./pipeline";

// Reads the open tab's text inside the browser. Needs `tabs` + host permissions:
// activeTab does not work from a side-panel button (chrome-extensions skill, rule 12).
export async function readActivePage(): Promise<Page> {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (tab?.id === undefined) throw new Error("No active tab");
  // Read the text that is already on screen; do not wait for ads and trackers to finish loading.
  const [injection] = await chrome.scripting.executeScript({ target: { tabId: tab.id }, func: extractPage, injectImmediately: true });
  return injection?.result as Page;
}
