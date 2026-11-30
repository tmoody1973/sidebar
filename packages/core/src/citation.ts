// Citations for a bill, built by code from record facts only: title, number, Congress or session, the year and date of
// the first dated action, and the official address. No AI text, no article text (rules 2 and 4).
// Patterns and their sources are listed in test/citation.test.ts. Copying one makes no request.

import { parseBillId } from "./billId";
import { stageDates } from "./history";
import { ordinal } from "./labels";
import type { BillRecord } from "./record";

export type CitationStyle = "apa" | "mla" | "chicago";

const MLA_MONTHS = ["Jan.", "Feb.", "Mar.", "Apr.", "May", "June", "July", "Aug.", "Sept.", "Oct.", "Nov.", "Dec."];
const BILL_WORD: Partial<Record<string, string>> = { hr: "House Bill", s: "Senate Bill", ab: "Assembly Bill", sb: "Senate Bill" };

const mlaDate = (iso: string): string => `${Number(iso.slice(8, 10))} ${MLA_MONTHS[Number(iso.slice(5, 7)) - 1]} ${iso.slice(0, 4)}`;

// "Congress.gov" and docs addresses read without the scheme in MLA, as in the MLA Style Center's examples.
const bare = (url: string): string => url.replace(/^https?:\/\//, "");

// A Congress's first session falls in the odd year, its second in the even year.
const session = (iso: string): string => (Number(iso.slice(0, 4)) % 2 === 1 ? "1st session" : "2nd session");

// APA and Chicago defer to the Bluebook for state bills; not confirmed, so not offered for Wisconsin bills.
export function citationStyles(r: BillRecord): CitationStyle[] {
  return r.jurisdiction === "us" ? ["apa", "mla", "chicago"] : ["mla"];
}

function mlaBody(r: BillRecord, introduced: string | null): string {
  const type = parseBillId(r.billId)?.type;
  const word = (type && BILL_WORD[type]) ? `${BILL_WORD[type]} ${r.displayNumber.replace(/^\D+/, "")}` : r.displayNumber;
  if (r.jurisdiction === "wi") {
    return `Wisconsin State, Legislature. ${word}. Wisconsin State Legislature, ${introduced ? `${mlaDate(introduced)}, ` : ""}${bare(r.officialUrl)}.`;
  }
  const chamber = r.originChamber === "Senate" ? "Senate" : "House";
  const where = [`${ordinal(r.congressOrSession)} Congress`, introduced ? session(introduced) : null, word].filter(Boolean).join(", ");
  return `United States, Congress, ${chamber}. ${r.shortTitle ?? r.title}. Congress.gov, ${bare(r.officialUrl)}. ${where}${introduced ? `, introduced ${mlaDate(introduced)}` : ""}.`;
}

export function citation(r: BillRecord, style: CitationStyle): string {
  if (!citationStyles(r).includes(style)) throw new Error(`No ${style} citation for a ${r.jurisdiction} bill`);
  const introduced = stageDates(r).reachedOn[0];
  if (style === "mla") return mlaBody(r, introduced);
  const title = r.shortTitle ?? r.title;
  const year = introduced ? ` (${introduced.slice(0, 4)})` : "";
  const head = `${title}, ${r.displayNumber}, ${ordinal(r.congressOrSession)} Cong.${year}`;
  if (style === "chicago") return `${head}, ${r.officialUrl}.`;
  // "Cong." already ends in a period; a year in parentheses needs one after it.
  return `${head}${year ? "." : ""} ${r.officialUrl}`;
}
