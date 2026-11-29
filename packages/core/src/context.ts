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

// A story sentence ends in . ! or ? after a lowercase letter, digit or closing mark. The dots in "H.R. 2" or
// "Rep." do not count, so a bill page's menus and headings (no sentence at all) give no quote.
const SENTENCE_ENDING = /[\p{Ll}\p{N}"'”’)\]][.!?](?<!\b(?:Rep|Reps|Sen|Sens|Gov|Lt|Gen|Mr|Mrs|Ms|Dr|St|Jr|Sr|Rev|Sgt|No|Inc|Co|Corp|vs)\.)["'”’)\]]?(?:\s|$)/u;

export function storyQuote(snippet: string, focus?: string): string | null {
  return SENTENCE_ENDING.test(snippet) ? shortQuote(snippet, focus) : null;
}

// focus: the bill mention. When the text is long, the cut keeps the mention in view.
export function shortQuote(text: string, focus?: string, max = 280): string {
  const clean = text.replace(/\s+/g, " ").trim();
  if (clean.length <= max) return clean;
  const at = focus ? clean.indexOf(focus) : -1;
  if (at === -1 || at + focus!.length <= max) return cutAtWord(clean, 0, max);
  const start = Math.max(0, at - Math.floor((max - focus!.length) / 2));
  const wordStart = start === 0 ? 0 : clean.indexOf(" ", start) + 1 || start;
  return `…${cutAtWord(clean, Math.min(wordStart, at), max)}`;
}

function cutAtWord(clean: string, start: number, max: number): string {
  const rest = clean.slice(start);
  if (rest.length <= max) return rest;
  const cut = rest.slice(0, max);
  const space = cut.lastIndexOf(" ");
  return `${(space > 0 ? cut.slice(0, space) : cut).trimEnd()}…`;
}
