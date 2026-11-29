import { describe, expect, it } from "vitest";
import { findBillCandidates } from "../src/candidates";

const one = (text: string) => {
  const found = findBillCandidates(text);
  expect(found).toHaveLength(1);
  return found[0]!;
};

describe("findBillCandidates: federal forms", () => {
  it.each([
    ["The House passed H.R. 1234 on Tuesday.", "hr", 1234],
    ["The House passed HR 1234 on Tuesday.", "hr", 1234],
    ["The House passed H. R. 1234 on Tuesday.", "hr", 1234],
    ["The House passed H.R.1234 on Tuesday.", "hr", 1234],
    ["Senators took up S. 456 today.", "s", 456],
    ["Senators took up S.456 today.", "s", 456],
    ["They adopted H.Res. 7 by voice vote.", "hres", 7],
    ["They adopted S.J.Res. 3 last week.", "sjres", 3],
    ["They adopted H.Con.Res. 14 in May.", "hconres", 14],
  ] as const)("%s", (text, type, number) => {
    expect(one(text)).toMatchObject({ jurisdiction: "us", type, number });
  });
});

describe("findBillCandidates: Wisconsin forms", () => {
  it.each([
    ["Lawmakers debated AB 50 on Thursday.", "ab", 50],
    ["Lawmakers debated SB 12 on Thursday.", "sb", 12],
    ["Lawmakers debated Assembly Bill 50 on Thursday.", "ab", 50],
    ["Lawmakers debated Senate Bill 12 on Thursday.", "sb", 12],
    ["Lawmakers debated AJR 4 on Thursday.", "ajr", 4],
  ] as const)("%s", (text, type, number) => {
    expect(one(text)).toMatchObject({ jurisdiction: "wi", type, number });
  });

  it("returns AB 5 as a candidate even in an unrelated context (the model drops it)", () => {
    expect(one("The AB 5 jeans sold out.")).toMatchObject({ jurisdiction: "wi", type: "ab", number: 5 });
  });
});

describe("findBillCandidates: no false positives", () => {
  it.each([
    "The Buffalo Bills won on Sunday.",
    "Bill Smith said the vote was close.",
    "The House passed a bill to cap insulin costs.",
    "S. Smith wrote the report.",
    "Section 5 of the law applies.",
    "The HR department hired 12 people.",
  ])("%s", (text) => {
    expect(findBillCandidates(text)).toEqual([]);
  });
});

describe("findBillCandidates: shape and limits", () => {
  it("keeps the raw text, index, and a snippet with the sentences before and after", () => {
    const text = "Opening line. Intro sentence. Leaders scheduled H.R. 2 for a vote. It passed 220 to 215. Later news.";
    const c = one(text);
    expect(c.raw).toBe("H.R. 2");
    expect(text.slice(c.index, c.index + c.raw.length)).toBe("H.R. 2");
    expect(c.snippet).toContain("Leaders scheduled H.R. 2 for a vote.");
    expect(c.snippet).toContain("It passed 220 to 215.");
    expect(c.snippet).toContain("Intro sentence.");
    expect(c.snippet).not.toContain("Opening line");
    expect(c.snippet).not.toContain("Later news");
  });

  it("cuts the quote at blank lines too, so menus do not run into it (congress.gov, 2026-11-29)", () => {
    const text = "Citation\n\nSubscribe\n\nShare/Save\n\nSite Feedback\n\nHome > Legislation > 119th Congress > H.R.5408\n\nH.R.5408 - Faster Labor Contracts Act\n119th Congress (2025-2026) | Get alerts\n\nBill\n\nHide Overview";
    const c = one(text);
    expect(c.quoteSnippet).toContain("Home > Legislation > 119th Congress > H.R.5408");
    expect(c.quoteSnippet).not.toContain("Subscribe");
    expect(c.quoteSnippet).not.toContain("Hide Overview");
  });

  it("keeps a paragraph that opens with the bill number next to the one before it, in the quote", () => {
    const c = one("Other news.\n\nThe House acted on the law.\n\nH.R. 815 would extend the program.\n\nLater news.");
    expect(c.quoteSnippet).toContain("The House acted on the law.");
    expect(c.quoteSnippet).toContain("H.R. 815 would extend the program.");
    expect(c.quoteSnippet).not.toContain("Other news");
  });

  it("does not let headings shrink the model's snippet: it still reaches the body text (C3, 2026-11-29)", () => {
    // Cut at blank lines, the snippet here was headings only and the on-device check passed a wrong bill.
    const text = "Intro paragraph about the reserve.\n\nAdministrative and Government Law\n\nWhat Is HR 44?\n\nSPR Drawdown Rules and Restricted Entities\n\nThe bill would bar sales of reserve oil to China. Other text follows.";
    const c = one(text);
    expect(c.snippet).toContain("bar sales of reserve oil to China");
  });

  it("caps the snippet at 600 characters", () => {
    const text = `${"word ".repeat(300)}H.R. 9 ${"more ".repeat(300)}.`;
    const c = one(text);
    expect(c.snippet.length).toBeLessThanOrEqual(600);
    expect(c.snippet).toContain("H.R. 9");
  });

  it("dedupes repeated citations", () => {
    expect(findBillCandidates("H.R. 2 passed. Critics of H.R. 2 objected. HR 2 now goes on.")).toHaveLength(1);
  });

  it("caps at 10 candidates in text order", () => {
    const text = Array.from({ length: 15 }, (_, i) => `Then H.R. ${i + 1} came up.`).join(" ");
    const found = findBillCandidates(text);
    expect(found).toHaveLength(10);
    expect(found.map((c) => c.number)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
  });

  it("scans a 300k-character page in under 200 ms", () => {
    const text = `${"Plain filler text without any citations. ".repeat(7400)}Finally H.R. 77 appeared.`;
    expect(text.length).toBeGreaterThan(300_000);
    const start = performance.now();
    const found = findBillCandidates(text);
    expect(performance.now() - start).toBeLessThan(200);
    expect(found.map((c) => c.number)).toEqual([77]);
  });
});

describe("findBillCandidates: formats seen in real coverage", () => {
  it("reads Roll Call's undotted S 1837", () => {
    expect(one("Senators advanced S 1837 on Tuesday.")).toMatchObject({ jurisdiction: "us", type: "s", number: 1837 });
  });
  it("reads House Bill 22 as federal", () => {
    expect(one("Republicans passed House Bill 22 last spring.")).toMatchObject({ jurisdiction: "us", type: "hr", number: 22 });
  });
  it("marks Senate Bill 761 as uncertain between Congress and Wisconsin", () => {
    expect(one("Lawmakers debated Senate Bill 761 this week.")).toMatchObject({ jurisdiction: "wi", type: "sb", number: 761, ambiguous: true });
  });
  it("keeps SB 12 as plainly Wisconsin", () => {
    expect(one("Lawmakers debated SB 12 this week.").ambiguous).toBeFalsy();
  });
  it("does not read a lone capital S in prose as a bill", () => {
    expect(findBillCandidates("Plan S won approval. Grade S is the top tier.")).toEqual([]);
  });
});

describe("snippets keep titles and initials inside the sentence", () => {
  it("does not end a sentence at Rep., Sen. or a middle initial", () => {
    const text = "Lawmakers voted Tuesday. AB 840, coauthored by Rep. Shannon Zimmerman (R-River Falls) and Sen. Romaine Quinn (R-Birchwood), establishing regulations of data centers, passed 53-44. Sen. Richard J. Durbin objected.";
    const [c] = findBillCandidates(text);
    expect(c!.snippet).toContain("establishing regulations of data centers");
  });

  it("ends a sentence after a closing curly quote", () => {
    const text = "Earlier remarks came first. “It is not one new hoop they have to jump through.” AB 226 would prohibit schools serving meals with certain ingredients. Others disagreed.";
    expect(findBillCandidates(text)[0]!.snippet.startsWith("“It is not one new hoop")).toBe(true);
  });
});

describe("snippets include the sentence before the number", () => {
  it("keeps the subject when it comes one sentence earlier", () => {
    const text = "Some unrelated opener here. The bill would require Wisconsin to share FoodShare data. The Assembly passed the bill, AB 1027, in a 54-39 vote. Kaul joined a lawsuit. Later news followed.";
    const snippet = findBillCandidates(text)[0]!.snippet;
    expect(snippet.startsWith("The bill would require Wisconsin to share FoodShare data.")).toBe(true);
    expect(snippet).toContain("Kaul joined a lawsuit.");
    expect(snippet).not.toContain("Later news");
  });
});
