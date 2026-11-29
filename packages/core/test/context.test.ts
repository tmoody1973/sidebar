import { describe, expect, it } from "vitest";
import { contextParagraph, shortQuote, storyQuote } from "../src/context";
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

describe("storyQuote", () => {
  it("quotes a real sentence from the story", () => {
    expect(storyQuote("Leaders scheduled H.R. 2 for a vote. It passed 220 to 215.", "H.R. 2")).toBe("Leaders scheduled H.R. 2 for a vote. It passed 220 to 215.");
  });

  it("returns nothing for menu and heading text with no sentence (congress.gov bill page)", () => {
    expect(storyQuote("Site Feedback\n\nHome > Legislation > 119th Congress > H.R.5408\n\nH.R.5408 - Faster Labor Contracts Act\n119th Congress (2025-2026) | Get alerts", "H.R.5408")).toBeNull();
  });

  it("does not mistake the dots in a bill number for a sentence end", () => {
    expect(storyQuote("See H.R. 2 and S. 5 under Rep. Smith", "H.R. 2")).toBeNull();
  });

  it("counts a sentence that ends in an acronym (PR #6 review)", () => {
    expect(storyQuote("The House passed H.R. 815 to fund NASA.", "H.R. 815")).toBe("The House passed H.R. 815 to fund NASA.");
  });

  it("needs the sentence to be in the block that holds the bill number, not a neighbouring one (PR #6 review)", () => {
    expect(storyQuote("Other news.\n\nH.R. 815 — Energy Act\n\nSubscribe", "H.R. 815")).toBeNull();
  });

  it("leaves bylines and headings around the sentence out of the quote", () => {
    expect(storyQuote("LegalClarity Team\n\nPublished Apr 1, 2026\n\nThe Act, designated as H.R. 22 in the 118th Congress, would bar oil sales to China.\n\nRelated Articles", "H.R. 22")).toBe(
      "The Act, designated as H.R. 22 in the 118th Congress, would bar oil sales to China.",
    );
  });

  it("keeps neighbouring paragraphs that are sentences", () => {
    expect(storyQuote("The House acted on the law.\n\nH.R. 815 would extend the program.", "H.R. 815")).toBe("The House acted on the law. H.R. 815 would extend the program.");
  });

  it("counts a sentence that ends in a closing quote or a number", () => {
    expect(storyQuote("“We will pass H.R. 2,” she said.", "H.R. 2")).not.toBeNull();
    expect(storyQuote("The vote on H.R. 2 was 220 to 215.", "H.R. 2")).not.toBeNull();
  });
});
