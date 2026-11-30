// Runs INSIDE the news page via chrome.scripting.executeScript, so it must be self-contained:
// no imports and no outside variables (Chrome serialises the function body).

export function extractPage(): { title: string; text: string; published?: string; dateline?: string; lang?: string; url: string; scope: "selection" | "article" } {
  const lang = document.documentElement.lang || undefined;
  const MIN_SELECTION = 200;
  const meta = (selector: string) => document.querySelector<HTMLMetaElement>(selector)?.content || undefined;
  const published =
    meta('meta[property="article:published_time"]') ??
    meta('meta[name="pubdate"]') ??
    meta('meta[name="date"]') ??
    document.querySelector("time[datetime]")?.getAttribute("datetime") ??
    undefined;
  const dateline = /\b(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sept?|Oct|Nov|Dec)[a-z]*\.?\s+\d{1,2},\s+\d{4}\b/.exec((document.body.textContent ?? "").slice(0, 3000))?.[0];

  // "Select the text and try again": a long enough selection wins.
  const selected = getSelection()?.toString().trim() ?? "";
  if (selected.length >= MIN_SELECTION) return { title: document.title, text: selected, published, dateline, lang, url: location.href, scope: "selection" };

  // The longest <article>: some sites put a player or promo in the first one (NPR's first is its radio player).
  // If every <article> is a short card (La Nacion), use <main>, then the whole page.
  const MIN_ROOT = 500;
  const longest = [...document.querySelectorAll("article")].reduce<Element | null>(
    (best, el) => ((el.textContent?.length ?? 0) > (best?.textContent?.length ?? 0) ? el : best),
    null,
  );
  const main = document.querySelector("main");
  const big = (el: Element | null) => (el && (el.textContent?.length ?? 0) >= MIN_ROOT ? el : null);
  const root = (big(longest) ?? big(main) ?? document.body).cloneNode(true) as HTMLElement;
  root.querySelectorAll("script, style, nav, header, footer, aside, form, iframe, noscript").forEach((el) => el.remove());
  // A detached copy has no layout, so innerText behaves like textContent and loses paragraph breaks.
  // End every block with a blank line: "law.</p><p>H.R. 815" stays two sentences, and menu items or headings with
  // no full stop do not run into the text around a bill number (findBillCandidates splits at blank lines).
  root.querySelectorAll("p, li, h1, h2, h3, h4, h5, h6, blockquote, div, br, td, tr, section, figcaption").forEach((el) => el.append("\n\n"));
  const text = (root.textContent ?? "").replace(/[ \t]+\n/g, "\n").replace(/\n{3,}/g, "\n\n");
  return { title: document.title, text, published, dateline, lang, url: location.href, scope: "article" };
}
