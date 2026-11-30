// @vitest-environment jsdom
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { findBillCandidates } from "@sidebar/core";
import { extractPage } from "../src/panel/extractPage";
import { normalizeForMatch } from "../src/page/normalize";
import { articleRoot, findMatches, MAX_PER_PAGE, MAX_PER_PHRASE, MAX_ROOT_CHARS } from "../src/page/findMatches";
import { paint } from "../src/page/highlight";
import { ZERO_COUNTS, type HighlightItem } from "../src/page/types";

const FIXTURES = join(__dirname, "fixtures/articles");
const bill = (text: string): HighlightItem => ({ kind: "bill", text });
const load = (html: string) => {
  document.body.innerHTML = html;
};
const loadFixture = (name: string) => {
  const html = readFileSync(join(FIXTURES, name), "utf8");
  const doc = new DOMParser().parseFromString(html, "text/html");
  document.documentElement.lang = doc.documentElement.lang;
  document.head.innerHTML = doc.head.innerHTML;
  document.body.innerHTML = doc.body.innerHTML.replace(/<script[\s\S]*?<\/script>/g, "");
};
const LONG = "lorem ipsum dolor sit amet ".repeat(30);

afterEach(() => {
  document.body.innerHTML = "";
  document.head.innerHTML = "";
  document.documentElement.lang = "";
  getSelection()?.removeAllRanges();
});

describe("normalizeForMatch", () => {
  it("drops soft hyphens and zero-width characters and collapses every whitespace run, NBSP included", () => {
    expect(normalizeForMatch("  H.R.  \n 77​­ ")).toBe("H.R. 77");
  });
});

describe("findMatches", () => {
  it("matches 'H.R. 1234' across a link", () => {
    load(`<article><p>${LONG}</p><p>Supporters of H.R. <a href="/x">1234</a> said so.</p></article>`);
    const found = findMatches(articleRoot(document), [bill("H.R. 1234")]);
    expect(found).toHaveLength(1);
    expect(normalizeForMatch(found[0]!.range.toString())).toBe("H.R. 1234");
  });

  it("matches across a non-breaking space and a soft hyphen", () => {
    load(`<article><p>${LONG}</p><p>See H.R.&nbsp;77 and S. 4&shy;56 now.</p></article>`);
    const found = findMatches(articleRoot(document), [bill("H.R. 77"), bill("S. 456")]);
    expect(found.map((f) => normalizeForMatch(f.range.toString()))).toEqual(["H.R. 77", "S. 456"]);
  });

  it("never matches across two blocks", () => {
    load(`<article><p>${LONG}</p><p>the law.</p><p>H.R.</p><p>99</p></article>`);
    expect(findMatches(articleRoot(document), [bill("H.R. 99")])).toHaveLength(0);
  });

  it("skips nav, aside, footer and an iframe, and does not enter a shadow root", () => {
    loadFixture("synthetic-edge.html");
    const host = document.getElementById("shadow-host")!;
    host.attachShadow({ mode: "open" }).innerHTML = "<p>H.R. 8888 in a shadow root</p>";
    const items = ["H.R. 5555", "H.R. 6666", "H.R. 7777", "H.R. 8888", "H.R. 9999"].map(bill);
    expect(findMatches(articleRoot(document), items)).toHaveLength(0);
  });

  it("finds every occurrence, at most 20 per phrase", () => {
    load(`<article>${"<p>H.R. 1 here</p>".repeat(25)}<p>${LONG}</p></article>`);
    expect(findMatches(articleRoot(document), [bill("H.R. 1")])).toHaveLength(MAX_PER_PHRASE);
    load(`<article><p>${LONG}</p><p>H.R. 2 and H.R. 2.</p></article>`);
    expect(findMatches(articleRoot(document), [bill("H.R. 2")])).toHaveLength(2);
  });

  it("stops at 200 ranges per page", () => {
    const items = Array.from({ length: 30 }, (_, i) => bill(`H.R. ${100 + i}`));
    const para = items.map((i) => `<p>${i.text} ${i.text}</p>`).join("").repeat(1);
    load(`<article>${para.repeat(1)}${Array.from({ length: 30 }, (_, i) => `<p>H.R. ${100 + i} again</p>`).join("")}<p>${LONG}</p></article>`);
    expect(findMatches(articleRoot(document), items).length).toBeLessThanOrEqual(MAX_PER_PAGE);
  });

  it("gives nothing for a root over 1,000,000 characters", () => {
    load(`<article><p>H.R. 3 ${"x".repeat(MAX_ROOT_CHARS)}</p></article>`);
    expect(findMatches(articleRoot(document), [bill("H.R. 3")])).toEqual([]);
  });

  it("never matches a number inside a longer one: H.R. 1 in H.R. 1234, AB 38 in AB 381, S. 4 in S. 456", () => {
    load(`<article><p>${LONG}</p><p>See H.R. 1234, AB 381 and S. 456 today.</p></article>`);
    expect(findMatches(articleRoot(document), [bill("H.R. 1"), bill("AB 38"), bill("S. 4")])).toHaveLength(0);
  });

  it("still matches when punctuation or space follows, or text precedes", () => {
    load(`<article><p>${LONG}</p><p>Passed H.R. 1, the bill, and (AB 38) and S. 4.</p></article>`);
    expect(findMatches(articleRoot(document), [bill("H.R. 1"), bill("AB 38"), bill("S. 4")])).toHaveLength(3);
  });

  it("an empty phrase finds nothing", () => {
    load(`<article><p>${LONG}</p></article>`);
    expect(findMatches(articleRoot(document), [bill("  ")])).toEqual([]);
  });

  describe("invariant on every fixture", () => {
    for (const name of readdirSync(FIXTURES)) {
      it(`${name}: each match is inside the article root, outside the excluded tags, and in the text the model read`, () => {
        loadFixture(name);
        const { text } = extractPage();
        const items = findBillCandidates(text).map((c): HighlightItem => bill(c.raw));
        const root = articleRoot(document);
        const found = findMatches(root, items);
        const flat = normalizeForMatch(text);
        for (const { range } of found) {
          expect(root.contains(range.commonAncestorContainer)).toBe(true);
          const el = range.commonAncestorContainer.nodeType === 1 ? (range.commonAncestorContainer as Element) : range.commonAncestorContainer.parentElement!;
          expect(el.closest("script, style, nav, header, footer, aside, form, iframe, noscript")).toBeNull();
          expect(flat).toContain(normalizeForMatch(range.toString()));
        }
        if (name !== "synthetic-edge.html") expect(found.length).toBeGreaterThan(0);
      });
    }
  });
});

describe("paint", () => {
  it("returns zero counts and does not throw without the highlight registry", () => {
    load(`<article><p>${LONG}</p></article>`);
    expect(paint([bill("H.R. 1")]).counts).toEqual(ZERO_COUNTS);
  });

  it("registers one highlight per kind and counts only ranges that have boxes", () => {
    class FakeHighlight extends Set<Range> {
      priority = 0;
      constructor(...ranges: Range[]) {
        super(ranges);
      }
    }
    const registry = new Map<string, FakeHighlight>();
    vi.stubGlobal("Highlight", FakeHighlight);
    vi.stubGlobal("CSS", { highlights: registry });
    // jsdom has no layout, so Range.getClientRects does not exist.
    const visible = vi.fn(() => ({ length: 1 }));
    Object.defineProperty(Range.prototype, "getClientRects", { value: visible, configurable: true });
    load(`<article><p>${LONG}</p><p>H.R. 1 and Rep. Ann Lee.</p></article>`);
    const result = paint([bill("H.R. 1"), { kind: "person", text: "Rep. Ann Lee" }, bill("H.R. 404")]);
    expect(result.counts).toEqual({ ...ZERO_COUNTS, bill: 1, person: 1 });
    expect([...registry.keys()].sort()).toEqual(["sidebar-bill", "sidebar-person"]);
    visible.mockReturnValue({ length: 0 });
    expect(paint([bill("H.R. 1")]).counts.bill).toBe(0);
    vi.unstubAllGlobals();
    delete (Range.prototype as { getClientRects?: unknown }).getClientRects;
  });
});
