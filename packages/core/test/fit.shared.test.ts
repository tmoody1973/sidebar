import { describe, expect, it } from "vitest";
import { sharedKeywords } from "../src/fit";

describe("sharedKeywords", () => {
  it("lists real topic words both texts use, treating plurals as the same word", () => {
    expect(sharedKeywords("Foster bill would bolster tech use to monitor AI financial risks", "Financial Artificial Intelligence Risk Reduction Act")).toEqual(["financial", "risk"]);
  });
  it("ignores generic legislative words", () => {
    expect(sharedKeywords("The House passed a federal bill", "A bill to amend federal law in the House")).toEqual([]);
  });
});
