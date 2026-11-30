// The browser-side calls that put Sidebar's marks on the tab that was read, and take them off again.
// No React and no Firebase, so the service worker can import it. Nothing here goes over the network: chrome.scripting
// stays inside the browser. Always aimed at one document (documentIds), so a tab that has moved on is never painted.

import { ZERO_COUNTS, type HighlightItem, type PageTarget, type PaintResult } from "./page/types";

const SCRIPT = "highlight.js";
const STYLE = "highlight.css";

const scopeOf = (target: PageTarget) => ({ tabId: target.tabId, documentIds: [target.documentId] });
const none = (): PaintResult => ({ counts: { ...ZERO_COUNTS }, ms: 0 });

// Runs INSIDE the page, so it is serialised: no outside names, the zeros are written out.
const paintInPage = (items: HighlightItem[]): PaintResult =>
  globalThis.sidebarHighlight?.paint(items) ?? { counts: { bill: 0, person: 0, "idea-device": 0, "idea-cloud": 0 }, ms: 0 };
const clearInPage = (): void => globalThis.sidebarHighlight?.clear();

export async function showHighlights(target: PageTarget, items: HighlightItem[]): Promise<PaintResult> {
  const scope = scopeOf(target);
  try {
    await chrome.scripting.insertCSS({ target: scope, files: [STYLE] });
    await chrome.scripting.executeScript({ target: scope, files: [SCRIPT] });
    const [painted] = await chrome.scripting.executeScript({ target: scope, func: paintInPage, args: [items] });
    return (painted?.result as PaintResult | undefined) ?? none();
  } catch (error) {
    // A page that cannot be scripted, or that was left: the cards do not depend on the marks.
    console.error("Could not highlight the article", error);
    return none();
  }
}

export async function clearHighlights(target: PageTarget): Promise<void> {
  const scope = scopeOf(target);
  // Each step on its own: a page that is gone rejects both, and that is fine.
  await chrome.scripting.executeScript({ target: scope, func: clearInPage }).catch(() => undefined);
  await chrome.scripting.removeCSS({ target: scope, files: [STYLE] }).catch(() => undefined);
}
