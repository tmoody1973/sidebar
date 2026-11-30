import { clearHighlights } from "./highlightTab";
import type { PageTarget } from "./page/types";

// Opens the side panel when the toolbar icon is clicked.
// Property name is openPanelOnActionClick (chrome-extensions skill, rule 2).
chrome.sidePanel
  .setPanelBehavior({ openPanelOnActionClick: true })
  .catch((error: unknown) => console.error("Could not set side panel behaviour", error));

// The panel keeps a port open while it is open. When it closes the port drops, and any marks Sidebar drew in the read
// tab are taken off (sidePanel.onClosed needs Chrome 142; the extension supports 139). The panel recorded the tab in
// storage.session after it painted (useHighlights.ts). Nothing here reads a page or sends anything.
const PANEL_PORT = "sidebar-panel";
const HIGHLIGHT_TARGET = "highlightTarget";

chrome.runtime.onConnect.addListener((port) => {
  if (!port.name.startsWith(`${PANEL_PORT}:`)) return;
  // Each panel has its own id: only its own marks are cleared when it closes.
  const key = `${HIGHLIGHT_TARGET}:${port.name.slice(PANEL_PORT.length + 1)}`;
  port.onDisconnect.addListener(() => {
    void (async () => {
      try {
        const stored = (await chrome.storage.session.get(key))[key] as PageTarget | undefined;
        if (!stored) return;
        await chrome.storage.session.remove(key);
        await clearHighlights(stored);
      } catch (error) {
        console.error("Could not clear the highlights when the panel closed", error);
      }
    })();
  });
});

// First install only: open the setup page once (plan 2A, D6a). tabs.create needs no permission for an extension page.
chrome.runtime.onInstalled.addListener(({ reason }) => {
  if (reason === "install") {
    chrome.tabs.create({ url: chrome.runtime.getURL("onboarding.html") }).catch((error: unknown) => console.error("Could not open the setup page", error));
  }
});
