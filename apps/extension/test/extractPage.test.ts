// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest";
import { extractPage } from "../src/panel/extractPage";

afterEach(() => {
  document.documentElement.lang = "";
  document.body.innerHTML = "";
  document.head.innerHTML = "";
  getSelection()?.removeAllRanges();
});

describe("extractPage", () => {
  it("reads the page language from <html lang>", () => {
    document.documentElement.lang = "es";
    document.body.innerHTML = "<article><p>El Senado aprobó la ley.</p></article>";
    expect(extractPage().lang).toBe("es");
  });

  it("hands over the address of the document it read, so text and address always come from the same page", () => {
    document.body.innerHTML = "<article><p>The Senate passed the bill.</p></article>";
    expect(extractPage().url).toBe(location.href);
  });

  it("leaves the language out when the page does not say", () => {
    document.body.innerHTML = "<article><p>The Senate passed the bill.</p></article>";
    expect(extractPage().lang).toBeUndefined();
  });

  it("keeps a line break between paragraphs so a bill number that opens a paragraph is separate", () => {
    document.body.innerHTML = "<article><p>The House acted on the law.</p><p>H.R. 815 would extend the program.</p></article>";
    const { text } = extractPage();
    expect(text).toMatch(/law\.\s*\n\s*H\.R\. 815/);
  });

  it("ends every block with a blank line, so menu items and headings are separate from the text around them", () => {
    document.body.innerHTML = "<main><ul><li>Citation</li><li>Subscribe</li></ul><h1>H.R.5408 - Faster Labor Contracts Act</h1><p>" + "Filler text. ".repeat(50) + "</p></main>";
    const { text } = extractPage();
    expect(text).toMatch(/Citation\n\n\s*Subscribe\n\n\s*H\.R\.5408 - Faster Labor Contracts Act\n\n/);
  });

  it("reads the longest article, not a small widget that comes first (NPR, C5)", () => {
    const story = "Eleven states cut Medicaid coverage for refugees. ".repeat(20);
    document.body.innerHTML = `<article class="player-item">WUWM 89.7 FM On Air Now</article><article class="story"><p>${story}</p></article><article class="recommended-story">Another headline</article>`;
    const { text } = extractPage();
    expect(text).toContain("Eleven states cut Medicaid coverage");
    expect(text).not.toContain("On Air Now");
  });

  it("falls back to <main>, then the page, when every <article> is a short card (La Nacion, C6)", () => {
    const story = "El proyecto H.R. 4393 fue aprobado por la Cámara. ".repeat(20);
    document.body.innerHTML = `<article>Titular corto uno</article><article>Titular corto dos</article><main><p>${story}</p></main>`;
    expect(extractPage().text).toContain("H.R. 4393");
    document.body.innerHTML = `<article>Titular corto uno</article><div><p>${story}</p></div>`;
    expect(extractPage().text).toContain("H.R. 4393");
  });

  it("drops navigation, scripts and footers", () => {
    document.body.innerHTML = "<nav>Menu</nav><article><p>Body text here.</p></article><footer>Footer</footer><script>var x=1</script>";
    const { text } = extractPage();
    expect(text).toContain("Body text here.");
    expect(text).not.toMatch(/Menu|Footer|var x/);
  });

  it("uses the reader's selection when it is long enough", () => {
    const long = "Selected paragraph about S. 12 and the budget. ".repeat(6);
    document.body.innerHTML = `<article><p>Other text.</p><p id="sel">${long}</p></article>`;
    const range = document.createRange();
    range.selectNodeContents(document.getElementById("sel")!);
    getSelection()!.addRange(range);
    const { text } = extractPage();
    expect(text).toContain("Selected paragraph about S. 12");
    expect(text).not.toContain("Other text.");
  });

  it('says scope "selection" for a long selection and "article" otherwise (highlights paint only for the article)', () => {
    const long = "Selected paragraph about S. 12 and the budget. ".repeat(6);
    document.body.innerHTML = `<article><p>Other text.</p><p id="sel">${long}</p></article>`;
    expect(extractPage().scope).toBe("article");
    const range = document.createRange();
    range.selectNodeContents(document.getElementById("sel")!);
    getSelection()!.addRange(range);
    expect(extractPage().scope).toBe("selection");
  });

  it("ignores a short selection", () => {
    document.body.innerHTML = '<article><p>Article body text.</p><p id="sel">tiny</p></article>';
    const range = document.createRange();
    range.selectNodeContents(document.getElementById("sel")!);
    getSelection()!.addRange(range);
    expect(extractPage().text).toContain("Article body text.");
  });

  it("reads the published date from meta tags", () => {
    document.head.innerHTML = '<meta property="article:published_time" content="2025-06-10T09:00:00Z">';
    document.body.innerHTML = "<article><p>Text.</p></article>";
    expect(extractPage().published).toBe("2025-06-10T09:00:00Z");
  });
});
