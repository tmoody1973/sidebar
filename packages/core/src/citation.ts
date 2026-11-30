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

function mlaBody(r: BillRecord, introduced: string | null): string {
  const type = parseBillId(r.billId)?.type;
  const word = (type && BILL_WORD[type]) ? `${BILL_WORD[type]} ${r.displayNumber.replace(/^\D+/, "")}` : r.displayNumber;
  if (r.jurisdiction === "wi") {
    return `Wisconsin State, Legislature. ${word}. Wisconsin State Legislature, ${introduced ? `${mlaDate(introduced)}, ` : ""}${bare(r.officialUrl)}.`;
  }
  const chamber = r.originChamber === "Senate" ? "Senate" : "House";
  return `United States, Congress, ${chamber}. ${r.shortTitle ?? r.title}. Congress.gov, ${bare(r.officialUrl)}. ${ordinal(r.congressOrSession)} Congress, ${word}${introduced ? `, introduced ${mlaDate(introduced)}` : ""}.`;
}

export function citation(r: BillRecord, style: CitationStyle): string {
  const introduced = stageDates(r).reachedOn[0];
  if (style === "mla") return mlaBody(r, introduced);
  const title = r.shortTitle ?? r.title;
  const where = r.jurisdiction === "us" ? `${ordinal(r.congressOrSession)} Cong.` : `${r.congressOrSession}–${r.congressOrSession + 1} Wis. Leg.`;
  const year = introduced ? ` (${introduced.slice(0, 4)})` : "";
  const head = `${title}, ${r.displayNumber}, ${where}${year}`;
  if (style === "chicago") return `${head}, ${r.officialUrl}.`;
  // "Cong." already ends in a period; a year in parentheses needs one after it.
  return `${head}${year ? "." : r.jurisdiction === "us" ? "" : "."} ${r.officialUrl}`;
}
