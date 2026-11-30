import { describe, expect, it } from "vitest";
import { lawmakerNameIn, parseWatchKeywords, placesOf, SEARCH_PHRASE, watchName, WHERE_LABEL } from "../src/watchWords";
import type { Member } from "../src/members";

const M: Member[] = [
  { id: "B001230", first: "Tammy", last: "Baldwin", nickname: null, full: "Tammy Baldwin", chamber: "Senate", state: "WI" },
  { id: "S000033", first: "Bernard", last: "Sanders", nickname: "Bernie", full: "Bernard Sanders", chamber: "Senate", state: "VT" },
  { id: "F000454", first: "Bill", last: "Foster", nickname: null, full: "Bill Foster", chamber: "House", state: "IL" },
];
const ok = (t: string) => parseWatchKeywords(t, M);
const NAME = (p: string) => `"${p}" looks like a lawmaker's name. Topic watches follow issues, not people.`;
const CHARS = (p: string) => `"${p}" can use only letters, numbers, spaces, hyphens and apostrophes.`;
const NO_TOPIC = (p: string) => `"${p}" has no topic word. Add a word about the issue, such as housing.`;

describe("parseWatchKeywords", () => {
  it("splits on commas and trims", () => {
    expect(ok("school funding, voucher")).toEqual({ ok: true, keywords: ["school funding", "voucher"] });
  });
  it("drops case-duplicates, keeping the first spelling", () => {
    expect(ok("Insulin, insulin")).toEqual({ ok: true, keywords: ["Insulin"] });
  });
  it.each([
    ["", "Enter a few words about an issue, such as school funding."],
    [" , ", "Enter a few words about an issue, such as school funding."],
    ["a1, b1, c1, d1, e1, f1", "Use at most five phrases, separated by commas."],
    ["x".repeat(41), `"${"x".repeat(20)}…" is too long. Keep each phrase under 40 characters.`],
    ["price: cap", CHARS("price: cap")],
    ['"insulin" prices', CHARS('"insulin" prices')],
    ["the bill", NO_TOPIC("the bill")],
    ["act", NO_TOPIC("act")],
    ["Sen. Baldwin", NAME("Sen. Baldwin")],
    ["Senator Baldwin", NAME("Senator Baldwin")],
    ["Tammy Baldwin", NAME("Tammy Baldwin")],
    ["Bernie Sanders", NAME("Bernie Sanders")],
  ])("refuses %j", (text, message) => {
    expect(ok(text)).toEqual({ ok: false, message });
  });
  it("allows a surname alone and place names", () => {
    expect(ok("drug price").ok).toBe(true);
    expect(ok("Brown County").ok).toBe(true);
    expect(ok("Foster care").ok).toBe(true);
  });
});

describe("lawmakerNameIn", () => {
  it("ignores accents, case and spacing", () => {
    expect(lawmakerNameIn("TAMMY  baldwín", M)).toBe(true);
  });
  it("catches an honorific with a full stop", () => {
    expect(lawmakerNameIn("Sen. Baldwin", M)).toBe(true);
  });
});

describe("watchName and places", () => {
  it("names a watch from its phrases", () => {
    expect(watchName(["rent increases", "tenant notice"])).toBe("Rent increases and tenant notice");
    expect(watchName(["a", "b", "c"])).toBe("A, b and c");
    expect(watchName(["insulin"])).toBe("Insulin");
  });
  it("lists the places", () => {
    expect(placesOf("both")).toEqual(["us", "wi"]);
    expect(placesOf("wi")).toEqual(["wi"]);
    expect(WHERE_LABEL.both).toBe("Congress and Wisconsin");
  });
  it("exports the shared phrase rule", () => {
    expect(SEARCH_PHRASE.test("school funding")).toBe(true);
    expect(SEARCH_PHRASE.test("a:b")).toBe(false);
  });
});
