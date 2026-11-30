// Finds Sidebar's phrases in the LIVE page, as DOM Ranges. Never changes the page. Page-side bundle: imports only
// types and normalize.ts.
// A phrase that is not found is skipped: a miss is acceptable, a wrong mark is not.

import { isInvisible, isSpace, normalizeForMatch } from "./normalize";
import type { HighlightItem, HighlightKind } from "./types";

export const MAX_PER_PHRASE = 20;
export const MAX_PER_PAGE = 200;
export const MAX_ROOT_CHARS = 1_000_000;
const MIN_ROOT = 500;
// The same exclusions and block list as extractPage.ts (panel), which is injected as a serialised function and cannot
// import this file. The invariant test in findMatches.test.ts pins the two together.
const EXCLUDED = new Set(["SCRIPT", "STYLE", "NAV", "HEADER", "FOOTER", "ASIDE", "FORM", "IFRAME", "NOSCRIPT"]);
const BLOCKS = new Set(["P", "LI", "H1", "H2", "H3", "H4", "H5", "H6", "BLOCKQUOTE", "DIV", "BR", "TD", "TR", "SECTION", "FIGCAPTION"]);
const WORDLIKE = /[\p{L}\p{N}]/u;
// A private-use character that no phrase contains: no match can span two blocks.
const SEPARATOR = "";

export interface Match {
  kind: HighlightKind;
  range: Range;
}

// ponytail: repeats extractPage's choice (longest <article> of 500+ characters, else <main>, else <body>).
export function articleRoot(doc: Document): Element {
  const longest = [...doc.querySelectorAll("article")].reduce<Element | null>(
    (best, el) => ((el.textContent?.length ?? 0) > (best?.textContent?.length ?? 0) ? el : best),
    null,
  );
  const big = (el: Element | null) => (el && (el.textContent?.length ?? 0) >= MIN_ROOT ? el : null);
  return big(longest) ?? big(doc.querySelector("main")) ?? doc.body;
}

interface TextMap {
  text: string;
  nodes: Text[];
  offsets: number[];
}

// One pass: the normalised text of the root, with the (node, offset) each kept character came from.
function buildMap(root: Element): TextMap | null {
  const chars: string[] = [];
  const nodes: Text[] = [];
  const offsets: number[] = [];
  const emit = (ch: string, node: Text | null, offset: number) => {
    chars.push(ch);
    nodes.push(node as Text);
    offsets.push(offset);
  };
  const walker = root.ownerDocument.createTreeWalker(root, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT, {
    acceptNode: (n) => (n.nodeType === 1 && EXCLUDED.has((n as Element).tagName) ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT),
  });
  for (let n = walker.nextNode(); n; n = walker.nextNode()) {
    if (n.nodeType === 1) {
      if (BLOCKS.has((n as Element).tagName)) emit(SEPARATOR, null, 0);
      continue;
    }
    const t = n as Text;
    for (let i = 0; i < t.data.length; i++) {
      const ch = t.data[i]!;
      if (isInvisible(ch)) continue;
      if (isSpace(ch)) {
        const last = chars[chars.length - 1];
        if (last === " " || last === SEPARATOR || last === undefined) continue;
        emit(" ", t, i);
      } else emit(ch, t, i);
      if (chars.length > MAX_ROOT_CHARS) return null;
    }
  }
  return { text: chars.join(""), nodes, offsets };
}

export function findMatches(root: Element, items: readonly HighlightItem[]): Match[] {
  const map = buildMap(root);
  if (!map) return [];
  const doc = root.ownerDocument;
  const found: Match[] = [];
  for (const { kind, text } of items) {
    const needle = normalizeForMatch(text);
    if (!needle) continue;
    let count = 0;
    for (let at = map.text.indexOf(needle); at !== -1 && count < MAX_PER_PHRASE; at = map.text.indexOf(needle, at + needle.length)) {
      if (found.length >= MAX_PER_PAGE) return found;
      // A hit inside a longer word or number ("H.R. 1" in "H.R. 1234") is a different thing: skip it.
      if (WORDLIKE.test(map.text[at - 1] ?? "") || WORDLIKE.test(map.text[at + needle.length] ?? "")) continue;
      const last = at + needle.length - 1;
      const range = doc.createRange();
      range.setStart(map.nodes[at]!, map.offsets[at]!);
      range.setEnd(map.nodes[last]!, map.offsets[last]! + 1);
      found.push({ kind, range });
      count += 1;
    }
  }
  return found;
}
