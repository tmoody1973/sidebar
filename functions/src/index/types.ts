// One record in the nightly index of official bill descriptions. Every string comes from the official text.

export interface IndexedBill {
  billId: string;
  title: string;
  /** Official plain-language descriptions (Congress: the newest CRS summary; Wisconsin: the index lines). */
  lines: string[];
  /** Official subject headings (Congress: policy area first, then legislative subjects). */
  subjects: string[];
  sponsorId: string | null;
  /** Latest action date, YYYY-MM-DD, or "". */
  updated: string;
}

const XML_ENTITIES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'" };
const HTML_ENTITIES: Record<string, string> = {
  ...XML_ENTITIES, nbsp: " ", times: "×", mdash: "—", ndash: "–", lsquo: "‘", rsquo: "’", ldquo: "“", rdquo: "”", hellip: "…", sect: "§",
};

function decodeWith(table: Record<string, string>, s: string): string {
  return s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (whole, body: string) => {
    const lower = body.toLowerCase();
    // Own names only: "&constructor;" must not read Object's prototype.
    if (Object.hasOwn(table, lower)) return table[lower]!;
    const code = lower.startsWith("#x") ? parseInt(lower.slice(2), 16) : lower.startsWith("#") ? Number(lower.slice(1)) : NaN;
    // A surrogate code point alone is not a character: left as written.
    const isSurrogate = code >= 0xd800 && code <= 0xdfff;
    return Number.isInteger(code) && code > 0 && code <= 0x10ffff && !isSurrogate ? String.fromCodePoint(code) : whole;
  });
}

/** XML layer: the five XML entities and numeric references; anything else is left as written. */
export const decodeXml = (s: string): string => decodeWith(XML_ENTITIES, s);
/** HTML layer: XML entities plus &nbsp; (a normal space) and common typographic names; unknown names stay as written. */
export const decodeHtml = (s: string): string => decodeWith(HTML_ENTITIES, s);

/** Removes tags (block tags and <br> become a space); entities are left alone. */
export function stripTags(markup: string): string {
  return markup.replace(/<\/?(?:br|p|li|div|ul|ol|tr|h\d)\b[^>]*>/gi, " ").replace(/<[^>]*>/g, "");
}

export const collapse = (s: string): string => s.replace(/\s+/g, " ").trim();

/** Tags removed, then entities decoded, whitespace collapsed. */
export function plainText(markup: string): string {
  return collapse(decodeHtml(stripTags(markup)));
}

/** The first `max` characters, counted by code point so a surrogate pair is never split. */
export function cut(s: string, max: number): string {
  return Array.from(s).slice(0, max).join("");
}
