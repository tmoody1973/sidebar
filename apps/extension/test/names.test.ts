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
    ["FOSTER, Bill", ["foster"]],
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
  ])("%j blocks %j", (name, expected) => {
    expect([...blockedWords(name)].sort()).toEqual([...expected].sort());
  });

  it("a cut that would leave no name keeps the whole name, so the surname is still blocked", () => {
    expect(blockedWords("(D-Ill.) Foster")).toContain("foster");
  });

  it("never throws on odd input", () => {
    for (const name of [" ", ",", "(", " of ", "Rep. ,", "D-Ill."]) expect(() => blockedWords(name)).not.toThrow();
  });
});
