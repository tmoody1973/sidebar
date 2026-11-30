import type { PaintCounts } from "../page/types";

// What the marks in the article mean. In the panel, not on the page: an element on the page would be a change to it
// (decision 016, CLAUDE.md UX rules). Text only, not a control. A line shows only for marks that are visible.
// Green is verbatim from mockups/ExtIssue.dc.html; the blue and amber lines are NEW WORDING (no design shows them).
const LINES = [
  { id: "blue", text: "Blue underline: a bill number or lawmaker Sidebar found in this article", color: "#163BA6", background: "#E3ECFF", swatch: "#1F4FD8", shown: (c: PaintCounts) => c.bill + c.person > 0 },
  { id: "green", text: "Green underline: a policy idea Sidebar found on your device", color: "#0B6B50", background: "#E3F4EE", swatch: "#0B6B50", shown: (c: PaintCounts) => c["idea-device"] > 0 },
  { id: "amber", text: "Amber underline: a policy idea found in the cloud, with your permission", color: "#7A3A05", background: "#FDF0E1", swatch: "#7A3A05", shown: (c: PaintCounts) => c["idea-cloud"] > 0 },
] as const;

export function HighlightLegend({ counts }: { counts: PaintCounts }) {
  const lines = LINES.filter((line) => line.shown(counts));
  if (lines.length === 0) return null;
  return (
    <div className="flex flex-col gap-2">
      {lines.map((line) => (
        <p
          key={line.id} data-legend={line.id}
          className="flex items-center gap-2 self-start rounded-lg px-3 py-2 text-[13px]"
          style={{ color: line.color, backgroundColor: line.background }}
        >
          <span aria-hidden="true" className="inline-block h-1 w-[18px] shrink-0 rounded-sm" style={{ backgroundColor: line.swatch }} />
          {line.text}
        </p>
      ))}
    </div>
  );
}
