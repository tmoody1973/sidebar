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
  it("keeps the raw text, index, and a snippet with the next sentence", () => {
    const text = "Intro sentence. Leaders scheduled H.R. 2 for a vote. It passed 220 to 215. Later news.";
    const c = one(text);
    expect(c.raw).toBe("H.R. 2");
    expect(text.slice(c.index, c.index + c.raw.length)).toBe("H.R. 2");
    expect(c.snippet).toContain("Leaders scheduled H.R. 2 for a vote.");
    expect(c.snippet).toContain("It passed 220 to 215.");
    expect(c.snippet).not.toContain("Intro sentence");
  });

  it("caps the snippet at 400 characters", () => {
    const text = `${"word ".repeat(200)}H.R. 9 ${"more ".repeat(200)}.`;
    const c = one(text);
    expect(c.snippet.length).toBeLessThanOrEqual(400);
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
    expect(c!.snippet.startsWith("AB 840")).toBe(true);
  });

  it("ends a sentence after a closing curly quote", () => {
    const text = "“It is not one new hoop they have to jump through.” AB 226 would prohibit schools serving meals with certain ingredients. Others disagreed.";
    expect(findBillCandidates(text)[0]!.snippet.startsWith("AB 226")).toBe(true);
  });
});
