// Shared by the panel and the script that runs inside the news page. Types and one constant only: no imports,
// so the page-side bundle stays tiny.

export type HighlightKind = "bill" | "person" | "idea-device" | "idea-cloud";

/** One phrase to mark, exactly as the story writes it. */
export interface HighlightItem {
  kind: HighlightKind;
  text: string;
}

/** How many marks are actually visible on the page, per kind. */
export type PaintCounts = Record<HighlightKind, number>;

export interface PaintResult {
  counts: PaintCounts;
  ms: number;
}

/** The tab and the exact document that was read; nothing is ever painted on a later page. */
export interface PageTarget {
  tabId: number;
  documentId: string;
}

export const ZERO_COUNTS: PaintCounts = { bill: 0, person: 0, "idea-device": 0, "idea-cloud": 0 };
