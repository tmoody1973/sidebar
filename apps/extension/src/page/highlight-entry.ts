// Bundled to dist/highlight.js (iife) and injected into the read tab by src/highlightTab.ts.
import { clear, paint } from "./highlight";

declare global {
  // eslint-disable-next-line no-var
  var sidebarHighlight: { paint: typeof paint; clear: typeof clear } | undefined;
}

if (!globalThis.sidebarHighlight) {
  globalThis.sidebarHighlight = { paint, clear };
  // A page restored from the back/forward cache keeps its highlight registry: take the marks off when it is left.
  addEventListener("pagehide", clear);
}
