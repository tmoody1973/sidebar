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

const NAMED: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", "#39": "'", nbsp: " ", times: "×" };

/** Decodes the entities the two sources use: named ones above plus numeric (&#8220; and &#x27;). */
export function decodeEntities(s: string): string {
  return s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (whole, body: string) => {
    const lower = body.toLowerCase();
    const named = NAMED[lower];
    if (named !== undefined) return named;
    const code = lower.startsWith("#x") ? parseInt(lower.slice(2), 16) : lower.startsWith("#") ? Number(lower.slice(1)) : NaN;
    return Number.isInteger(code) && code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : whole;
  });
}

/** Removes tags (block tags and <br> become a space) then decodes entities and collapses whitespace. */
export function plainText(markup: string): string {
  const stripped = markup.replace(/<\/?(?:br|p|li|div|ul|ol|tr|h\d)\b[^>]*>/gi, " ").replace(/<[^>]*>/g, "");
  return decodeEntities(stripped).replace(/\s+/g, " ").trim();
}
