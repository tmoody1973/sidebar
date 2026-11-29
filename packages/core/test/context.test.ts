import { describe, expect, it } from "vitest";
import { contextParagraph, shortQuote } from "../src/context";
import { longDate, stageLabel, whereLabel } from "../src/labels";
import { fromCongressGov } from "../src/record";
import { stageFromRecord } from "../src/stage";
import { fixture } from "./load";

const NOW = new Date("2026-11-28T12:00:00Z");
const hr1 = () =>
  fromCongressGov(
    fixture("congress-hr1.json"),
    fixture("congress-hr1-actions.json"),
    fixture("congress-hr1-summaries.json"),
    fixture("congress-hr1-cosponsors.json"),
    NOW,
    fixture("congress-hr1-titles.json"),
  );

describe("contextParagraph", () => {
  it("builds the paragraph from record fields only (H.R. 1)", () => {
    const r = hr1();
    const s = stageFromRecord(r);
    expect(r.shortTitle).toBe("One Big Beautiful Bill Act");
    expect(contextParagraph(r, s)).toBe(
      `${r.displayNumber} (${r.shortTitle}), ${whereLabel(r)}. Sponsor: ${r.sponsor!.name}, ${r.sponsor!.party}, ${r.sponsor!.state}. Stage: ${stageLabel(r, s)}. Last action, ${longDate(r.latestAction!.date)}: ${r.latestAction!.text} Official record: ${r.officialUrl}`,
    );
  });

  it("never includes the summary text", () => {
    const r = hr1();
    expect(contextParagraph(r, stageFromRecord(r))).not.toContain(r.summaryText!.slice(0, 40));
  });

  it("says 'not listed' for a missing sponsor and latest action", () => {
    const r = { ...hr1(), sponsor: null, latestAction: null };
    const p = contextParagraph(r, stageFromRecord(r));
    expect(p).toContain("Sponsor: not listed in the official record.");
    expect(p).toContain("Last action: not listed in the official record.");
    expect(p).not.toContain("null");
  });

  it("uses the full title when there is no short title", () => {
    const r = { ...hr1(), shortTitle: null };
    expect(contextParagraph(r, stageFromRecord(r))).toContain(`(${r.title})`);
  });

  it("adds a period when the latest action text has none", () => {
    const r = { ...hr1(), latestAction: { date: "2025-07-04", text: "Presented to President" } };
    expect(contextParagraph(r, stageFromRecord(r))).toContain("Presented to President. Official record:");
  });
});

describe("shortQuote", () => {
  it("leaves short text alone", () => expect(shortQuote("Lawmakers passed AB 50.")).toBe("Lawmakers passed AB 50."));

  it("cuts at a word boundary and adds an ellipsis", () => {
    const q = shortQuote("word ".repeat(100));
    expect(q.length).toBeLessThanOrEqual(281);
    expect(q.endsWith("…")).toBe(true);
    expect(q).not.toMatch(/\s…$/);
  });
});
