import { describe, expect, it } from "vitest";
import type { LedgerRow } from "@sidebar/core";
import { articleKey, mergeArticle, refreshArticle, rowsFor, startArticle, type ArticleRows } from "../src/panel/articleRows";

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

describe("the store", () => {
  it("an entry is created at the first start and never reset", () => {
    const a = startArticle(empty, "A", 10);
    const b = startArticle(mergeArticle(a, "A", [row("1", 11)], { from: 10, cloud: false }), "A", 50);
    expect(b.get("A")).toEqual({ since: 10, rows: [row("1", 11)] });
  });

  it("a merge adds the rows written since that work started, once each", () => {
    let s = startArticle(empty, "A", 10);
    s = mergeArticle(s, "A", [row("old", 5), row("1", 11)], { from: 10, cloud: false });
    s = mergeArticle(s, "A", [row("old", 5), row("1", 11), row("2", 21)], { from: 20, cloud: false });
    expect(rowsFor(s, "A")!.map((r) => r.id)).toEqual(["1", "2"]);
  });

  it("another article's rows written between two reads of this one are not merged into it", () => {
    let s = mergeArticle(startArticle(empty, "A", 10), "A", [row("a1", 11)], { from: 10, cloud: false });
    s = mergeArticle(startArticle(s, "B", 20), "B", [row("a1", 11), row("b1", 21)], { from: 20, cloud: false });
    s = mergeArticle(startArticle(s, "A", 30), "A", [row("a1", 11), row("b1", 21), row("a2", 31)], { from: 30, cloud: false });
    expect(rowsFor(s, "A")!.map((r) => r.id)).toEqual(["a1", "a2"]);
    expect(rowsFor(s, "B")!.map((r) => r.id)).toEqual(["b1"]);
  });

  it("a failed ledger read after a cloud step sets rows to null; a device step keeps them", () => {
    const s = mergeArticle(startArticle(empty, "A", 10), "A", [row("1", 11)], { from: 10, cloud: false });
    expect(rowsFor(mergeArticle(s, "A", null, { from: 20, cloud: false }), "A")!.map((r) => r.id)).toEqual(["1"]);
    expect(rowsFor(mergeArticle(s, "A", null, { from: 20, cloud: true }), "A")).toBeNull();
  });

  it("null stays until a later successful merge, which rebuilds from the first start (never claims less)", () => {
    let s = mergeArticle(startArticle(empty, "A", 10), "A", null, { from: 10, cloud: true });
    expect(rowsFor(s, "A")).toBeNull();
    s = mergeArticle(s, "A", [row("cloud", 11, { where: "cloud", door: "private", group: "g" }), row("2", 31)], { from: 30, cloud: false });
    expect(rowsFor(s, "A")!.map((r) => r.id)).toEqual(["cloud", "2"]);
  });

  it("a late summary refresh lands in its own article, and leaves out rows another article holds", () => {
    let s = mergeArticle(startArticle(empty, "A", 10), "A", [row("a1", 11)], { from: 10, cloud: false });
    s = mergeArticle(startArticle(s, "B", 20), "B", [row("a1", 11), row("b1", 21)], { from: 20, cloud: false });
    s = refreshArticle(s, "A", [row("a1", 11), row("b1", 21), row("summary", 25, { where: "cloud", door: "public" })]);
    expect(rowsFor(s, "A")!.map((r) => r.id)).toEqual(["a1", "summary"]);
    expect(rowsFor(s, "B")!.map((r) => r.id)).toEqual(["b1"]);
  });

  it("rowsFor: no key or no entry is null (no claim)", () => {
    expect(rowsFor(empty, null)).toBeNull();
    expect(rowsFor(empty, "A")).toBeNull();
    expect(rowsFor(startArticle(empty, "A", 1), "A")).toEqual([]);
  });

  it("every update returns a new map and leaves the old one as it was", () => {
    const a = startArticle(empty, "A", 10);
    const b = mergeArticle(a, "A", [row("1", 11)], { from: 10, cloud: false });
    expect(a.get("A")!.rows).toEqual([]);
    expect(b).not.toBe(a);
    expect(empty.size).toBe(0);
  });
});
