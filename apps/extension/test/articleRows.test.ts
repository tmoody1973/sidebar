import { describe, expect, it } from "vitest";
import { lookupSent, searchSent, sentSummary, type LedgerRow } from "@sidebar/core";
import { articleKey, mergeArticle, NOTHING_SENT, refreshArticle, rowsFor, sentNothing, startArticle, type ArticleRows } from "../src/panel/articleRows";

const row = (id: string, at: number, over: Partial<LedgerRow> = {}): LedgerRow =>
  ({ id, at, task: "Fetch official record", where: "lookup", door: "none", sent: `row ${id}`, ...over }) as LedgerRow;
const empty: ArticleRows = new Map();

describe("articleKey", () => {
  it("is the URL without its #fragment", () => {
    expect(articleKey({ title: "A", url: "https://news.example.com/a?id=1#comments" })).toBe("https://news.example.com/a?id=1");
    expect(articleKey({ title: "A", url: "https://news.example.com/a" })).toBe("https://news.example.com/a");
  });
  it("is the title when there is no URL", () => {
    expect(articleKey({ title: "House passes budget bill" })).toBe("House passes budget bill");
  });
  it("two copies of the same page have the same key", () => {
    expect(articleKey({ title: "x", url: "https://n.example/a#top" })).toBe(articleKey({ title: "y", url: "https://n.example/a" }));
  });
});

describe("sentNothing: may a card say that nothing at all left the device?", () => {
  it.each<[string, LedgerRow[] | null, boolean]>([
    ["no rows", [], true],
    ["rows that are not known", null, false],
    ["an on-device model call", [row("d", 1, { task: "Check bill numbers in context", where: "on-device", door: "private" })], true],
    ["a bill lookup", [row("l", 1, { sent: lookupSent("H.R. 1, 119th Congress", "Congress.gov") })], false],
    ["a related search", [row("s", 1, { task: "Search for related bills", sent: searchSent(["rent"], [], "Open States") })], false],
    ["a public summary sent to the cloud", [row("p", 1, { task: "Summarize official text", where: "cloud", door: "public" })], false],
    ["an approved cloud step", [row("c", 1, { task: "Cloud step", where: "cloud", door: "private", group: "g" })], false],
    ["a row the footer cannot read", [row("x", 1)], false],
  ])("%s", (_n, rows, expected) => expect(sentNothing(rows)).toBe(expected));

  it("is decided by the footer's own sentence, so a card and the footer cannot disagree", () => {
    expect(sentSummary([])).toBe(NOTHING_SENT);
    expect(NOTHING_SENT).toBe("Nothing has been sent.");
  });
});

describe("the store", () => {
  const cloudRow = (id: string, at: number, group: string) => row(id, at, { where: "cloud", door: "private", group });

  it("an entry is created at the first start and never reset", () => {
    const a = startArticle(empty, "A", 10);
    const b = startArticle(mergeArticle(a, "A", [row("1", 11)], { from: 10 }), "A", 50);
    expect(b.get("A")).toEqual({ since: 10, rows: [row("1", 11)], groups: [] });
  });

  it("a merge adds the rows written since that work started, once each", () => {
    let s = startArticle(empty, "A", 10);
    s = mergeArticle(s, "A", [row("old", 5), row("1", 11)], { from: 10 });
    s = mergeArticle(s, "A", [row("old", 5), row("1", 11), row("2", 21)], { from: 20 });
    expect(rowsFor(s, "A")!.map((r) => r.id)).toEqual(["1", "2"]);
  });

  it("another article's rows written between two reads of this one are not merged into it", () => {
    let s = mergeArticle(startArticle(empty, "A", 10), "A", [row("a1", 11)], { from: 10 });
    s = mergeArticle(startArticle(s, "B", 20), "B", [row("a1", 11), row("b1", 21)], { from: 20 });
    s = mergeArticle(startArticle(s, "A", 30), "A", [row("a1", 11), row("b1", 21), row("a2", 31)], { from: 30 });
    expect(rowsFor(s, "A")!.map((r) => r.id)).toEqual(["a1", "a2"]);
    expect(rowsFor(s, "B")!.map((r) => r.id)).toEqual(["b1"]);
  });

  // B: device steps send bill numbers and search words too, so they get no special case.
  it("a ledger that cannot be read after any work, on the device or in the cloud, leaves no claim", () => {
    const s = mergeArticle(startArticle(empty, "A", 10), "A", [row("1", 11)], { from: 10 });
    expect(rowsFor(mergeArticle(s, "A", null, { from: 20 }), "A")).toBeNull();
    expect(rowsFor(mergeArticle(s, "A", null, { from: 20, group: "g" }), "A")).toBeNull();
  });

  it("null stays until a later successful merge, which rebuilds from the first start (never claims less)", () => {
    let s = mergeArticle(startArticle(empty, "A", 10), "A", null, { from: 10, group: "g" });
    expect(rowsFor(s, "A")).toBeNull();
    s = mergeArticle(s, "A", [cloudRow("cloud", 11, "g"), row("2", 31)], { from: 30 });
    expect(rowsFor(s, "A")!.map((r) => r.id)).toEqual(["cloud", "2"]);
  });

  describe("C: a cloud approval that made a call must have a row in the ledger", () => {
    it("its row is there: the rows are kept", () => {
      const s = mergeArticle(startArticle(empty, "A", 10), "A", [cloudRow("c", 11, "g")], { from: 10, group: "g" });
      expect(rowsFor(s, "A")!.map((r) => r.id)).toEqual(["c"]);
    });

    it("no row of that approval: no claim", () => {
      const s = mergeArticle(startArticle(empty, "A", 10), "A", [row("lookup", 11), cloudRow("other", 12, "another approval")], { from: 10, group: "g" });
      expect(rowsFor(s, "A")).toBeNull();
    });

    it("and no later work brings the claim back, because the ledger still lacks what that approval sent", () => {
      let s = mergeArticle(startArticle(empty, "A", 10), "A", [], { from: 10, group: "g" });
      s = mergeArticle(s, "A", [row("lookup", 21)], { from: 20 }); // a device read that went well
      expect(rowsFor(s, "A")).toBeNull();
      s = mergeArticle(s, "A", [row("lookup", 21), cloudRow("c2", 31, "g2")], { from: 30, group: "g2" }); // a second cloud read that went well
      expect(rowsFor(s, "A")).toBeNull();
      s = refreshArticle(s, "A", [row("lookup", 21), cloudRow("c2", 31, "g2"), row("summary", 40, { where: "cloud", door: "public" })]);
      expect(rowsFor(s, "A")).toBeNull();
    });

    it("an unreadable ledger after the cloud step, readable later but still without the approval's row: no claim", () => {
      let s = mergeArticle(startArticle(empty, "A", 10), "A", null, { from: 10, group: "g" });
      s = mergeArticle(s, "A", [row("lookup", 21)], { from: 20 });
      expect(rowsFor(s, "A")).toBeNull();
    });

    it("an approval that made no call needs no row", () => {
      const s = mergeArticle(startArticle(empty, "A", 10), "A", [row("lookup", 11)], { from: 10 });
      expect(rowsFor(s, "A")!.map((r) => r.id)).toEqual(["lookup"]);
    });
  });

  describe("a card summary that settled late (refreshArticle)", () => {
    const summary = row("summary", 25, { where: "cloud", door: "public" });

    it("adds the public rows written since the article's first start; another article's lookups stay out", () => {
      let s = mergeArticle(startArticle(empty, "A", 10), "A", [row("a1", 11)], { from: 10 });
      s = mergeArticle(startArticle(s, "B", 20), "B", [row("a1", 11), row("b1", 21)], { from: 20 });
      s = refreshArticle(s, "A", [row("a1", 11), row("b1", 21), summary]);
      expect(rowsFor(s, "A")!.map((r) => r.id)).toEqual(["a1", "summary"]);
      expect(rowsFor(s, "B")!.map((r) => r.id)).toEqual(["b1"]);
    });

    // D: losing "The public summary was sent to the cloud." is worse than saying it twice.
    it("still adds a summary row that another article's read merged first", () => {
      let s = mergeArticle(startArticle(empty, "A", 10), "A", [row("a1", 11)], { from: 10 });
      s = mergeArticle(startArticle(s, "B", 20), "B", [row("a1", 11), row("b1", 21), summary], { from: 20 });
      expect(rowsFor(s, "B")!.map((r) => r.id)).toEqual(["b1", "summary"]);
      s = refreshArticle(s, "A", [row("a1", 11), row("b1", 21), summary]);
      expect(rowsFor(s, "A")!.map((r) => r.id)).toEqual(["a1", "summary"]);
    });

    it("a public row from before the article's first start is not added", () => {
      const s = mergeArticle(startArticle(empty, "A", 30), "A", [row("a1", 31)], { from: 30 });
      expect(rowsFor(refreshArticle(s, "A", [summary, row("a1", 31)]), "A")!.map((r) => r.id)).toEqual(["a1"]);
    });

    it("a ledger that cannot be read leaves no claim", () => {
      const s = mergeArticle(startArticle(empty, "A", 10), "A", [row("a1", 11)], { from: 10 });
      expect(rowsFor(refreshArticle(s, "A", null), "A")).toBeNull();
    });

    it("an article with no claim is rebuilt from its first start", () => {
      const s = mergeArticle(startArticle(empty, "A", 10), "A", null, { from: 10 });
      expect(rowsFor(refreshArticle(s, "A", [row("old", 5), row("a1", 11), summary]), "A")!.map((r) => r.id)).toEqual(["a1", "summary"]);
    });

    it("an article that was never started is left alone", () => {
      expect(refreshArticle(empty, "A", [summary])).toBe(empty);
    });
  });

  it("rowsFor: no key or no entry is null (no claim)", () => {
    expect(rowsFor(empty, null)).toBeNull();
    expect(rowsFor(empty, "")).toBeNull();
    expect(rowsFor(empty, "A")).toBeNull();
    expect(rowsFor(startArticle(empty, "A", 1), "A")).toEqual([]);
  });

  // F: an article with no URL and no title cannot be told apart from any other, so it never gets a claim.
  it("an empty key never gets a claim, whatever was recorded under it", () => {
    expect(rowsFor(mergeArticle(startArticle(empty, "", 10), "", [row("1", 11)], { from: 10 }), "")).toBeNull();
  });

  it("every update returns a new map and leaves the old one as it was", () => {
    const a = startArticle(empty, "A", 10);
    const b = mergeArticle(a, "A", [row("1", 11)], { from: 10 });
    expect(a.get("A")!.rows).toEqual([]);
    expect(b).not.toBe(a);
    expect(empty.size).toBe(0);
  });
});
