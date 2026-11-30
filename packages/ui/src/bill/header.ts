import { referralCommittee, type BillRecord } from "@sidebar/core";

const NO_SPONSOR = "Sponsor: Not listed in the official record";

// One line, same parts in the same order for every bill (rule 7). Party and state stay plain text (decision D6a).
export function sponsorLine(r: BillRecord): string {
  const s = r.sponsor;
  if (!s) return NO_SPONSOR;
  const place = s.state && `${s.state}${s.district ? `-${s.district}` : ""}`;
  const name = [s.name, s.party, place].filter(Boolean).join(", ");
  const unit = r.jurisdiction === "us" ? "cosponsor" : "other author";
  const count = r.cosponsorCount === null ? null : `${r.cosponsorCount} ${unit}${r.cosponsorCount === 1 ? "" : "s"}`;
  return [`Sponsor: ${name}`, count, referralCommittee(r.actions)].filter(Boolean).join(" · ");
}
