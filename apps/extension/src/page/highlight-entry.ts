// Bundled to dist/highlight.js (iife) and injected into the read tab by src/highlightTab.ts.
import { clear, paint } from "./highlight";

declare global {
  // eslint-disable-next-line no-var
  var sidebarHighlight: { paint: typeof paint; clear: typeof clear } | undefined;
}

globalThis.sidebarHighlight ??= { paint, clear };
