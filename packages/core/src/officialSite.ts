// Where to read a bill ourselves when the lookup failed. Built from the ID by code.

import { parseBillId } from "./billId";
import { ordinal } from "./labels";

const US_SLUG: Record<string, string> = {
  hr: "house-bill", s: "senate-bill", hres: "house-resolution", sres: "senate-resolution",
  hjres: "house-joint-resolution", sjres: "senate-joint-resolution",
  hconres: "house-concurrent-resolution", sconres: "senate-concurrent-resolution",
};

export function officialSite(billId: string):
  | { source: "Congress.gov" | "Open States"; siteName: "Congress.gov" | "the Wisconsin Legislature site"; url: string }
  | null {
  const p = parseBillId(billId);
  if (!p) return null;
  if (p.jurisdiction === "us") {
    return { source: "Congress.gov", siteName: "Congress.gov", url: `https://www.congress.gov/bill/${ordinal(p.congressOrSession)}-congress/${US_SLUG[p.type]}/${p.number}` };
  }
  return { source: "Open States", siteName: "the Wisconsin Legislature site", url: `https://docs.legis.wisconsin.gov/${p.congressOrSession}/proposals/${p.type}${p.number}` };
}
