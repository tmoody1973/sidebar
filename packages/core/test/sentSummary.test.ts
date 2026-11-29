import { describe, expect, it } from "vitest";
import { sentSummary } from "../src/sentSummary";

const lookup = (n: string, where = "Congress.gov") => ({
  task: "Fetch official record",
  where,
  sent: `Bill number: ${n}, 119th Congress. Sidebar's server then asked ${where} for this bill.`,
});
const search = (words = "rent increase notice, local rent rules", extra = "") => ({
  task: "Search for related bills",
  where: "lookup",
  sent: `Search words chosen on your device: ${words}.${extra} Sidebar's server then searched Open States.`,
});

describe("sentSummary", () => {
  it("nothing sent", () => expect(sentSummary([])).toBe("Nothing has been sent."));
  it("one number, two rows count once", () =>
    expect(sentSummary([lookup("H.R. 5408"), lookup("H.R. 5408")])).toBe("Sent from this page: the bill number only. Article text sent: none."));
  it("same number in two Congresses counts once", () => {
    const other = { ...lookup("H.R. 5408"), sent: "Bill number: H.R. 5408, 118th Congress. Sidebar's server then asked Congress.gov for this bill." };
    expect(sentSummary([lookup("H.R. 5408"), other])).toContain("the bill number only");
  });
  it("three numbers", () =>
    expect(sentSummary([lookup("H.R. 5408"), lookup("S. 12"), { ...lookup("AB 180", "Open States"), sent: "Bill number: AB 180, Wisconsin 2025. Sidebar's server then asked Open States for this bill." }])).toBe(
      "Sent from this page: 3 bill numbers only. Article text sent: none.",
    ));
  it("keywords only", () =>
    expect(sentSummary([search()])).toBe("Sent from this page: topic keywords only (rent increase notice, local rent rules). Article text sent: none."));
  it("number and keywords", () =>
    expect(sentSummary([lookup("H.R. 5408"), search()])).toBe(
      "Sent from this page: the bill number and topic keywords (rent increase notice, local rent rules). Article text sent: none.",
    ));
  it("account and on-device rows are ignored", () =>
    expect(sentSummary([{ ...lookup("H.R. 5408"), where: "account" }, { ...lookup("S. 1"), where: "on-device" }])).toBe("Nothing has been sent."));
  it("ignores other tasks", () =>
    expect(sentSummary([{ ...lookup("S. 1"), task: "Something else" }])).toBe("Nothing has been sent."));
  it("one lawmaker ID", () =>
    expect(sentSummary([search("rent increase notice", " Member IDs: F000454.")])).toBe("Sent from this page: topic keywords (rent increase notice) and 1 lawmaker ID. Article text sent: none."));
  it("lawmaker IDs count distinct across searches", () =>
    expect(sentSummary([search("a", " Member IDs: F000454, D000563."), search("b", " Member IDs: F000454.")])).toBe("Sent from this page: topic keywords (a, b) and 2 lawmaker IDs. Article text sent: none."));
  it("bill number, keywords and a lawmaker ID", () =>
    expect(sentSummary([lookup("S. 1"), search("a, b", " Member IDs: F000454.")])).toBe("Sent from this page: the bill number, topic keywords (a, b) and 1 lawmaker ID. Article text sent: none."));
  it("two bill numbers, keywords and two lawmaker IDs", () =>
    expect(sentSummary([lookup("S. 1"), lookup("H.R. 2"), search("a, b", " Member IDs: F000454, D000563.")])).toBe("Sent from this page: 2 bill numbers, topic keywords (a, b) and 2 lawmaker IDs. Article text sent: none."));
  it("several searches: keywords in first-seen order, no repeats", () =>
    expect(sentSummary([search("a b, c"), search("c, d")])).toBe("Sent from this page: topic keywords only (a b, c, d). Article text sent: none."));
  it("no search row means no keywords", () =>
    expect(sentSummary([lookup("S. 1")])).toBe("Sent from this page: the bill number only. Article text sent: none."));
});
