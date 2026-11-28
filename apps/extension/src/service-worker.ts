// Opens the side panel when the toolbar icon is clicked.
// Property name is openPanelOnActionClick (chrome-extensions skill, rule 2).
chrome.sidePanel
  .setPanelBehavior({ openPanelOnActionClick: true })
  .catch((error: unknown) => console.error("Could not set side panel behaviour", error));
