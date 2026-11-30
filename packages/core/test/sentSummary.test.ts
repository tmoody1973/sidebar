import { describe, expect, it } from "vitest";
import { lookupSent, searchSent, searchSources, sentSummary } from "../src/sentSummary";

// Real-shaped rows: the same builders the apps use to write the ledger.
const lookup = (n: string, source = "Congress.gov", label = `${n}, 119th Congress`) => ({
  task: "Fetch official record",
  where: "lookup",
  sent: lookupSent(label, source),
});
const search = (words = "rent increase notice, local rent rules", ids = "") => ({
  task: "Search for related bills",
  where: "lookup",
  sent: searchSent(words.split(", "), ids ? ids.split(", ") : [], "Open States"),
});
const cloud = { task: "Summarize official text", where: "cloud", door: "public", sent: "Public bill summary text" };

describe("sentSummary", () => {
  it("nothing sent", () => expect(sentSummary([])).toBe("Nothing has been sent."));
  it("one number, two rows count once", () =>
    expect(sentSummary([lookup("H.R. 5408"), lookup("H.R. 5408")])).toBe("Sent from this page: the bill number only. Article text sent: none."));
  it("same number in two Congresses counts once", () => {
    const other = lookup("H.R. 5408", "Congress.gov", "H.R. 5408, 118th Congress");
    expect(sentSummary([lookup("H.R. 5408"), other])).toContain("the bill number only");
  });
  it("three numbers", () =>
    expect(sentSummary([lookup("H.R. 5408"), lookup("S. 12"), lookup("AB 180", "Open States", "AB 180, Wisconsin 2025")])).toBe(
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
    expect(sentSummary([search("rent increase notice", "F000454")])).toBe("Sent from this page: topic keywords (rent increase notice) and 1 lawmaker ID. Article text sent: none."));
  it("lawmaker IDs count distinct across searches", () =>
    expect(sentSummary([search("a", "F000454, D000563"), search("b", "F000454")])).toBe("Sent from this page: topic keywords (a, b) and 2 lawmaker IDs. Article text sent: none."));
  it("bill number, keywords and a lawmaker ID", () =>
    expect(sentSummary([lookup("S. 1"), search("a, b", "F000454")])).toBe("Sent from this page: the bill number, topic keywords (a, b) and 1 lawmaker ID. Article text sent: none."));
  it("two bill numbers, keywords and two lawmaker IDs", () =>
    expect(sentSummary([lookup("S. 1"), lookup("H.R. 2"), search("a, b", "F000454, D000563")])).toBe("Sent from this page: 2 bill numbers, topic keywords (a, b) and 2 lawmaker IDs. Article text sent: none."));
  it("several searches: keywords in first-seen order, no repeats", () =>
    expect(sentSummary([search("a b, c"), search("c, d")])).toBe("Sent from this page: topic keywords only (a b, c, d). Article text sent: none."));
  it("no search row means no keywords", () =>
    expect(sentSummary([lookup("S. 1")])).toBe("Sent from this page: the bill number only. Article text sent: none."));

});

describe("ledger text builders", () => {
  it("lookupSent writes today's wording", () =>
    expect(lookupSent("H.R. 1, 119th Congress", "Congress.gov")).toBe("Bill number: H.R. 1, 119th Congress. Sidebar's server then asked Congress.gov for this bill."));
  it("searchSent writes today's wording, with and without member IDs", () => {
    expect(searchSent(["rent", "tenant law"], [], "Open States")).toBe("Search words chosen on your device: rent, tenant law. Sidebar's server then searched Open States.");
    expect(searchSent(["rent"], ["F000454", "D000563"], "Congress.gov and GovInfo")).toBe(
      "Search words chosen on your device: rent. Member IDs: F000454, D000563. Sidebar's server then searched Congress.gov and GovInfo.",
    );
  });
  it("round trip: a lookup row reads as the bill number", () =>
    expect(sentSummary([{ task: "Fetch official record", where: "lookup", sent: lookupSent("H.R. 1, 119th Congress", "Congress.gov") }])).toBe(
      "Sent from this page: the bill number only. Article text sent: none.",
    ));
  it("round trip: a search row without member IDs", () =>
    expect(sentSummary([{ task: "Search for related bills", where: "lookup", sent: searchSent(["rent", "tenant law"], [], "Open States") }])).toBe(
      "Sent from this page: topic keywords only (rent, tenant law). Article text sent: none.",
    ));
  it("round trip: a search row with member IDs", () =>
    expect(sentSummary([{ task: "Search for related bills", where: "lookup", sent: searchSent(["rent"], ["F000454", "D000563"], "Congress.gov and GovInfo") }])).toBe(
      "Sent from this page: topic keywords (rent) and 2 lawmaker IDs. Article text sent: none.",
    ));
  it("searchSent with chosenBy 'device' is exactly today's text; 'cloud' says the cloud model chose the words", () => {
    expect(searchSent(["rent"], [], "Open States", "device")).toBe(searchSent(["rent"], [], "Open States"));
    expect(searchSent(["rent", "tenant law"], ["F000454"], "Open States", "cloud")).toBe(
      "Search words chosen by the cloud model: rent, tenant law. Member IDs: F000454. Sidebar's server then searched Open States.",
    );
  });
  it("round trip: a cloud-chosen search row without member IDs", () =>
    expect(sentSummary([{ task: "Search for related bills", where: "lookup", sent: searchSent(["rent", "tenant law"], [], "Open States", "cloud") }])).toBe(
      "Sent from this page: topic keywords only (rent, tenant law). Article text sent: none.",
    ));
  it("round trip: a cloud-chosen search row with member IDs", () =>
    expect(sentSummary([{ task: "Search for related bills", where: "lookup", sent: searchSent(["rent"], ["F000454", "D000563"], "Congress.gov and GovInfo", "cloud") }])).toBe(
      "Sent from this page: topic keywords (rent) and 2 lawmaker IDs. Article text sent: none.",
    ));
  it("round trip: a keyword with a full stop in it", () =>
    expect(sentSummary([{ task: "Search for related bills", where: "lookup", sent: searchSent(["U.S. tariffs"], [], "Congress.gov and GovInfo") }])).toBe(
      "Sent from this page: topic keywords only (U.S. tariffs). Article text sent: none.",
    ));
});

describe("fails closed", () => {
  const sees = "Sent from this page: see the privacy ledger.";
  it("a lookup row it cannot read", () =>
    expect(sentSummary([{ task: "Fetch official record", where: "lookup", sent: "Looked up a bill." }])).toBe(sees));
  it("a search row it cannot read", () =>
    expect(sentSummary([{ task: "Search for related bills", where: "lookup", sent: "Searched for things." }])).toBe(sees));
  it("a search row with any other opening", () =>
    expect(sentSummary([{ task: "Search for related bills", where: "lookup", sent: "Search words chosen by someone: rent. Sidebar's server then searched Open States." }])).toBe(sees));
  it("one unreadable row among readable ones", () =>
    expect(sentSummary([lookup("S. 1"), { task: "Search for related bills", where: "lookup", sent: "Searched." }])).toBe(sees));
  it("an unreadable account or on-device lookup row is still ignored", () =>
    expect(sentSummary([{ task: "Fetch official record", where: "account", sent: "x" }, { task: "Fetch official record", where: "on-device", sent: "y" }])).toBe("Nothing has been sent."));
});

describe("cloud summaries", () => {
  it("bill number and a cloud summary", () =>
    expect(sentSummary([lookup("H.R. 1"), cloud])).toBe(
      "Sent from this page: the bill number only. Article text sent: none. The public summary was sent to the cloud.",
    ));
  it("a cloud summary only", () => expect(sentSummary([cloud])).toBe("Sent from this page: nothing. The public summary was sent to the cloud."));
  it("an on-device summary row adds nothing", () =>
    expect(sentSummary([{ ...cloud, where: "on-device" }])).toBe("Nothing has been sent."));
  // Fails closed: the proper wording for consented cloud article reads comes with that feature.
  it("a private-door cloud row fails closed", () =>
    expect(sentSummary([{ ...cloud, door: "private" }])).toBe("Sent from this page: see the privacy ledger."));
  it("a cloud row with door none, or no door, fails closed", () => {
    expect(sentSummary([{ ...cloud, door: "none" }])).toBe("Sent from this page: see the privacy ledger.");
    const { door: _door, ...noDoor } = cloud;
    expect(sentSummary([noDoor])).toBe("Sent from this page: see the privacy ledger.");
  });
  it("an on-device row is unaffected by its door", () =>
    expect(sentSummary([{ ...cloud, where: "on-device", door: "private" }])).toBe("Nothing has been sent."));
});

describe("approved cloud reads", () => {
  const step = { task: "Read article", where: "cloud", door: "private", group: "g1", sent: "Article text" };
  const A = "Article text sent: yes, to the cloud with your approval.";
  it("nothing else", () =>
    expect(sentSummary([step, step])).toBe("Sent from this page: article text, to the cloud with your approval."));
  it("one bill", () => expect(sentSummary([lookup("H.R. 1"), step])).toBe(`Sent from this page: the bill number. ${A}`));
  it("three bills", () =>
    expect(sentSummary([lookup("H.R. 1"), lookup("H.R. 2"), lookup("S. 3"), step])).toBe(`Sent from this page: 3 bill numbers. ${A}`));
  it("keywords", () => expect(sentSummary([search("a, b"), step])).toBe(`Sent from this page: topic keywords (a, b). ${A}`));
  it("bill and keywords", () =>
    expect(sentSummary([lookup("H.R. 1"), search("a, b"), step])).toBe(`Sent from this page: the bill number and topic keywords (a, b). ${A}`));
  it("keywords and lawmaker IDs", () =>
    expect(sentSummary([search("a, b", "X1, Y2"), step])).toBe(`Sent from this page: topic keywords (a, b) and 2 lawmaker IDs. ${A}`));
  it("bill, keywords and lawmaker IDs", () =>
    expect(sentSummary([lookup("H.R. 1"), search("a, b", "X1"), step])).toBe(
      `Sent from this page: the bill number, topic keywords (a, b) and 1 lawmaker ID. ${A}`,
    ));
  it("the public summary sentence still follows", () =>
    expect(sentSummary([step, cloud])).toBe("Sent from this page: article text, to the cloud with your approval. The public summary was sent to the cloud."));
  it("an ungrouped private cloud row still fails closed, even beside an approved step", () => {
    const { group: _g, ...ungrouped } = step;
    expect(sentSummary([ungrouped])).toBe("Sent from this page: see the privacy ledger.");
    expect(sentSummary([step, ungrouped])).toBe("Sent from this page: see the privacy ledger.");
  });
  it("a grouped cloud row with another door fails closed", () =>
    expect(sentSummary([step, { ...step, door: "none" }])).toBe("Sent from this page: see the privacy ledger."));
  it("an unreadable search row beats an approved step", () =>
    expect(sentSummary([step, { task: "Search for related bills", where: "lookup", sent: "x" }])).toBe("Sent from this page: see the privacy ledger."));
  it("source names: live is today's wording; the index names Sidebar's index; both parse and the footer is the same", () => {
    expect(searchSources("us", "live")).toBe("Congress.gov and GovInfo");
    expect(searchSources("wi", undefined)).toBe("Open States");
    expect(searchSources("us", "index")).toBe("Sidebar's index of Congress.gov records");
    expect(searchSources("wi", "index")).toBe("Sidebar's index of the Wisconsin Legislature's subject index");
    const row = (sources: string) => [{ task: "Search for related bills", where: "lookup", sent: searchSent(["rent", "U.S. tariffs"], ["F000454"], sources) }];
    const live = sentSummary(row(searchSources("us", "live")));
    expect(sentSummary(row(searchSources("us", "index")))).toBe(live);
    expect(sentSummary(row(searchSources("wi", "index")))).toBe(live);
    expect(live).toBe("Sent from this page: topic keywords (rent, U.S. tariffs) and 1 lawmaker ID. Article text sent: none.");
  });
  it("policy areas: the clause is written after member IDs, joined with semicolons (area names hold commas), and parses", () => {
    expect(searchSent(["rent"], ["F000454"], "Open States", "device", ["Arts, Culture, Religion", "Animals"])).toBe(
      "Search words chosen on your device: rent. Member IDs: F000454. Policy areas: Arts, Culture, Religion; Animals. Sidebar's server then searched Open States.",
    );
    expect(searchSent(["rent"], [], "Open States", "cloud", ["Animals"])).toBe("Search words chosen by the cloud model: rent. Policy areas: Animals. Sidebar's server then searched Open States.");
    expect(searchSent(["rent"], [], "Open States", "device", [])).toBe(searchSent(["rent"], [], "Open States")); // none sent: no clause
  });
});

describe("the footer counts policy areas", () => {
  const rowOf = (ids: string[], areas?: readonly string[], words = ["rent", "U.S. tariffs"]) =>
    ({ task: "Search for related bills", where: "lookup", sent: searchSent(words, ids, "Congress.gov and GovInfo", "device", areas) });
  const TWO = ["Arts, Culture, Religion", "Animals"];
  it("without lawmaker IDs: keywords and the areas, never 'only'", () => {
    expect(sentSummary([rowOf([], TWO)])).toBe("Sent from this page: topic keywords (rent, U.S. tariffs) and 2 policy areas. Article text sent: none.");
    expect(sentSummary([rowOf([], ["Animals"])])).toBe("Sent from this page: topic keywords (rent, U.S. tariffs) and 1 policy area. Article text sent: none.");
  });
  it("with lawmaker IDs: areas before the IDs", () =>
    expect(sentSummary([rowOf(["F000454"], TWO)])).toBe("Sent from this page: topic keywords (rent, U.S. tariffs), 2 policy areas and 1 lawmaker ID. Article text sent: none."));
  it("with bill numbers: the bill part first, as today", () => {
    expect(sentSummary([lookup("S. 1"), rowOf([], TWO, ["a", "b"])])).toBe("Sent from this page: the bill number, topic keywords (a, b) and 2 policy areas. Article text sent: none.");
    expect(sentSummary([lookup("S. 1"), lookup("H.R. 2"), rowOf(["F000454"], ["Animals"], ["a", "b"])])).toBe(
      "Sent from this page: 2 bill numbers, topic keywords (a, b), 1 policy area and 1 lawmaker ID. Article text sent: none.",
    );
  });
  it("counts distinct areas across rows; a row without areas adds none", () =>
    expect(sentSummary([rowOf([], TWO), rowOf([], ["Animals"]), search("rent")])).toBe(
      "Sent from this page: topic keywords (rent, U.S. tariffs) and 2 policy areas. Article text sent: none.",
    ));
  it("with an approved cloud read", () =>
    expect(sentSummary([rowOf([], ["Animals"], ["a", "b"]), { task: "Read article", where: "cloud", door: "private", group: "g1", sent: "Article text" }])).toBe(
      "Sent from this page: topic keywords (a, b) and 1 policy area. Article text sent: yes, to the cloud with your approval.",
    ));
  it("rows that sent no areas give byte-identical footers to today's", () => {
    expect(sentSummary([rowOf([])])).toBe("Sent from this page: topic keywords only (rent, U.S. tariffs). Article text sent: none.");
    expect(sentSummary([rowOf(["F000454"])])).toBe("Sent from this page: topic keywords (rent, U.S. tariffs) and 1 lawmaker ID. Article text sent: none.");
    expect(sentSummary([lookup("S. 1"), rowOf([], [], ["a", "b"])])).toBe("Sent from this page: the bill number and topic keywords (a, b). Article text sent: none.");
  });
});
