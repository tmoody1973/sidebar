// Bill IDs: `us-{congress}-{type}-{number}` and `wi-{session}-{type}-{number}`, lowercase.

export type Jurisdiction = "us" | "wi";

export type BillType =
  | "hr" | "s" | "hres" | "sres" | "hjres" | "sjres" | "hconres" | "sconres"
  | "ab" | "sb" | "ajr" | "sjr";

export interface BillIdParts {
  jurisdiction: Jurisdiction;
  congressOrSession: number;
  type: BillType;
  number: number;
}

const US_TYPES = ["hr", "s", "hres", "sres", "hjres", "sjres", "hconres", "sconres"] as const;
const WI_TYPES = ["ab", "sb", "ajr", "sjr"] as const;

export const BILL_ID_PATTERN = new RegExp(
  `^(?:us-[1-9]\\d{0,2}-(?:${US_TYPES.join("|")})|wi-(?:19|20)\\d{2}-(?:${WI_TYPES.join("|")}))-[1-9]\\d{0,4}$`,
);

const DISPLAY: Record<BillType, string> = {
  hr: "H.R.", s: "S.", hres: "H.Res.", sres: "S.Res.", hjres: "H.J.Res.", sjres: "S.J.Res.",
  hconres: "H.Con.Res.", sconres: "S.Con.Res.", ab: "AB", sb: "SB", ajr: "AJR", sjr: "SJR",
};

export function formatBillId(p: BillIdParts): string {
  return `${p.jurisdiction}-${p.congressOrSession}-${p.type}-${p.number}`;
}

export function parseBillId(id: string): BillIdParts | null {
  if (!BILL_ID_PATTERN.test(id)) return null;
  const [jurisdiction, congressOrSession, type, number] = id.split("-");
  return {
    jurisdiction: jurisdiction as Jurisdiction,
    congressOrSession: Number(congressOrSession),
    type: type as BillType,
    number: Number(number),
  };
}

export function displayNumber(p: Pick<BillIdParts, "jurisdiction" | "type" | "number">): string {
  return `${DISPLAY[p.type]} ${p.number}`;
}
