// Text the reader takes elsewhere. Built by code from the official record only: no AI text (rule 4),
// and never the article quote (rule 2).

import { longDate, stageLabel, whereLabel } from "./labels";
import type { BillRecord } from "./record";
import type { StageResult } from "./stage";

const NOT_LISTED = "not listed in the official record.";
const withPeriod = (s: string) => (/[.!?]$/.test(s) ? s : `${s}.`);

export function contextParagraph(record: BillRecord, stage: StageResult): string {
  const sponsor = record.sponsor ? `${[record.sponsor.name, record.sponsor.party, record.sponsor.state].filter(Boolean).join(", ")}.` : NOT_LISTED;
  const action = record.latestAction ? `, ${longDate(record.latestAction.date)}: ${withPeriod(record.latestAction.text)}` : `: ${NOT_LISTED}`;
  return [
    `${record.displayNumber} (${record.shortTitle ?? record.title}), ${whereLabel(record)}.`,
    `Sponsor: ${sponsor}`,
    `Stage: ${stageLabel(record, stage)}.`,
    `Last action${action}`,
    `Official record: ${record.officialUrl}`,
  ].join(" ");
}

export function shortQuote(text: string, max = 280): string {
  const clean = text.replace(/\s+/g, " ").trim();
  if (clean.length <= max) return clean;
  const cut = clean.slice(0, max);
  const space = cut.lastIndexOf(" ");
  return `${(space > 0 ? cut.slice(0, space) : cut).trimEnd()}…`;
}
