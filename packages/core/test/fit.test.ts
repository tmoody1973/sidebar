import { describe, expect, it } from "vitest";
import { fromCongressGov } from "../src/record";
import { isPlaceholder, titleSharesKeyword } from "../src/fit";
import { fixture } from "./load";

describe("isPlaceholder", () => {
  it("flags the 119th Congress H.R. 2 placeholder", () => {
    const r = fromCongressGov(fixture("congress-hr2-119.json"), { actions: [] }, { summaries: [] }, { pagination: { count: 0 } }, new Date("2026-11-28"));
    expect(isPlaceholder(r)).toBe(true);
  });
  it("does not flag H.R. 1", () => {
    const r = fromCongressGov(fixture("congress-hr1.json"), fixture("congress-hr1-actions.json"), fixture("congress-hr1-summaries.json"), fixture("congress-hr1-cosponsors.json"), new Date("2026-11-28"));
    expect(isPlaceholder(r)).toBe(false);
  });
});

describe("titleSharesKeyword", () => {
  it.each([
    ["Secure the Border Act", "Secure the Border Act of 2023", true],
    ["Insulin Price Cap Act", "An act to provide for reconciliation pursuant to title II of H. Con. Res. 14.", false],
    ["the budget bill", "State finances and appropriations, constituting the executive budget act", true],
    ["The Act", "The Bill", false],
  ] as const)("%s vs %s -> %s", (name, title, expected) => {
    expect(titleSharesKeyword(name, title)).toBe(expected);
  });
});
