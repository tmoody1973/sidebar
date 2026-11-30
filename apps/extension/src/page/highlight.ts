// Draws the marks with the browser's CSS Custom Highlight API: no element, attribute or style is added to the page.
// Runs inside the news page (isolated world). Sends nothing.

import { articleRoot, findMatches } from "./findMatches";
import { ZERO_COUNTS, type HighlightItem, type HighlightKind, type PaintResult } from "./types";

const KINDS: readonly HighlightKind[] = ["bill", "person", "idea-device", "idea-cloud"];
// Overlaps: bill and person win over a policy idea (priority settles which colour shows).
const PRIORITY: Record<HighlightKind, number> = { bill: 1, person: 1, "idea-device": 0, "idea-cloud": 0 };
const nameOf = (kind: HighlightKind) => `sidebar-${kind}`;
const supported = () => typeof CSS !== "undefined" && "highlights" in CSS && typeof Highlight === "function";

export function clear(): void {
  if (!supported()) return;
  for (const kind of KINDS) CSS.highlights.delete(nameOf(kind));
}

export function paint(items: readonly HighlightItem[]): PaintResult {
  if (!supported()) return { counts: { ...ZERO_COUNTS }, ms: 0 };
  const started = performance.now();
  clear();
  const counts = { ...ZERO_COUNTS };
  const matches = findMatches(articleRoot(document), items);
  for (const kind of KINDS) {
    const ranges = matches.filter((m) => m.kind === kind).map((m) => m.range);
    if (ranges.length === 0) continue;
    const highlight = new Highlight(...ranges);
    highlight.priority = PRIORITY[kind];
    CSS.highlights.set(nameOf(kind), highlight);
    // Only marks the reader can see: a range in hidden text has no boxes.
    counts[kind] = ranges.filter((r) => r.getClientRects().length > 0).length;
  }
  return { counts, ms: performance.now() - started };
}
