import { describe, expect, it } from "vitest";
import { blockedWords, words } from "../src/panel/names";

describe("words", () => {
  it("lower-cases, strips accents and splits on every non-letter, non-number run", () => {
    expect(words("Velázquez housing")).toContain("velazquez");
    const nb = words("Ocasio‑Cortez resolution"); // U+2011, a non-breaking hyphen
    expect(nb).toContain("ocasio");
    expect(nb).toContain("cortez");
    expect(words("  Foster's AI-plan, 2026! ")).toEqual(["foster", "s", "ai", "plan", "2026"]);
    expect(words("")).toEqual([]);
  });
});

describe("blockedWords", () => {
  it.each([
    ["Bill Foster", ["foster"]],
    ["Rep. Bill Foster", ["foster"]],
    ["Rep. Foster", ["foster"]],
    ["Foster", ["foster"]],
    ["Rep. Foster (D-Ill.)", ["foster"]],
    ["Rep. Foster of Illinois", ["foster"]],
    ["Sen. Baldwin, D-Wis.", ["baldwin"]],
    ["Sen. Baldwin D-Wis.", ["baldwin"]],
    ["Baldwin (D-Wis.)", ["baldwin"]],
    ["FOSTER, Bill", ["foster", "bill"]], // each comma part is a name on its own: over-blocks the first name, never leaks the surname
    ["Sen. Tammy Baldwin (D-Wis.)", ["baldwin"]],
    ["Alexandria Ocasio-Cortez", ["ocasio", "cortez"]],
    ["Rep. Ocasio-Cortez", ["ocasio", "cortez"]],
    ["Nydia Velázquez", ["velazquez"]],
    ["John Smith Jr.", ["smith"]],
    ["Martin Luther King III", ["luther", "king"]],
    ["", []],
    ["Rep.", ["rep"]],
    // Two people in one string: each is treated on its own.
    ["Rep. Bill Foster, D-Ill., and Sen. Tammy Baldwin", ["foster", "baldwin"]],
    ["Reps. Foster and Moore", ["foster", "moore"]],
    ["Bill Foster & Gwen Moore", ["foster", "moore"]],
    ["Bill Foster; Gwen Moore", ["foster", "moore"]],
    // A possessive is a tag, not part of the name.
    ["Rep. Foster's office", ["foster"]],
    ["Rep. Foster’s office", ["foster"]],
    ["Tom O'Sullivan", ["sullivan"]], // not a possessive: the apostrophe is inside the surname ("o" is under two letters)
    // A particle that opens a surname is blocked with it.
    ["Sen. Van Hollen", ["van", "hollen"]],
    ["de la Cruz", ["de", "la", "cruz"]],
    ["Rep. Monica De La Cruz", ["de", "la", "cruz"]],
    // A bracketed nickname or tag is removed wherever it sits; it never ends the name early.
    ["Rep. Pat (P.J.) Smith", ["smith"]],
    ["Rep. Pat Smith (D-Wis.)", ["smith"]],
    ["(D-Ill.) Bill Foster", ["foster"]],
    ["Rep. Bill (William Foster", ["bill"]], // an unclosed bracket ends the name: what is left is blocked whole
    // A comma list of people: every person is protected. A part that is only a party tag blocks nothing.
    ["Sen. Tammy Baldwin, Sen. Ron Johnson", ["baldwin", "johnson"]],
    ["Tammy Baldwin, Ron Johnson", ["baldwin", "johnson"]],
    ["Reps. Foster, Moore and Pocan", ["foster", "moore", "pocan"]],
    ["Rep. Bill Foster, Rep. Gwen Moore, and Sen. Baldwin", ["foster", "moore", "baldwin"]],
    ["Sen. Baldwin, D-Wis.", ["baldwin"]],
    ["Rep. Kim Schrier, M.D.", ["schrier"]],
  ])("%j blocks %j", (name, expected) => {
    expect([...blockedWords(name)].sort()).toEqual([...expected].sort());
  });

  it("a cut that would leave no name keeps the whole name, so the surname is still blocked", () => {
    expect(blockedWords("(D-Ill.) Foster")).toContain("foster");
  });

  it("a first word that is not a known first name is part of the surname (two-word surnames)", () => {
    const known = (w: string) => ["bill", "debbie", "lisa"].includes(w);
    expect([...blockedWords("Rep. Wasserman Schultz", known)].sort()).toEqual(["schultz", "wasserman"]);
    expect([...blockedWords("Rep. Blunt Rochester", known)].sort()).toEqual(["blunt", "rochester"]);
    expect(blockedWords("Rep. Debbie Wasserman Schultz", known).sort()).toEqual(["schultz", "wasserman"]);
    expect(blockedWords("Rep. Bill Foster", known)).toEqual(["foster"]); // a known first name stays usable ("AI bill")
    expect(blockedWords("Rep. Bill Foster")).toEqual(["foster"]); // with no roster, the first word is taken as a first name
  });

  it("never throws on odd input", () => {
    for (const name of [" ", ",", "(", " of ", "Rep. ,", "D-Ill."]) expect(() => blockedWords(name)).not.toThrow();
  });
});
