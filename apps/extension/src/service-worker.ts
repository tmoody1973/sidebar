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
  if (port.name !== PANEL_PORT) return;
  port.onDisconnect.addListener(() => {
    void (async () => {
      try {
        const stored = (await chrome.storage.session.get(HIGHLIGHT_TARGET))[HIGHLIGHT_TARGET] as PageTarget | undefined;
        if (!stored) return;
        await chrome.storage.session.remove(HIGHLIGHT_TARGET);
        await clearHighlights(stored);
      } catch (error) {
        console.error("Could not clear the highlights when the panel closed", error);
      }
    })();
  });
});
