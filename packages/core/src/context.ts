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

// A story sentence ends in . ! or ? after a lowercase letter, digit, closing mark or an acronym ("NASA.").
// The dots in "H.R. 2", "U.S." or "Rep." do not count, so a bill page's menus and headings give no quote.
const SENTENCE_ENDING = /(?:[\p{Ll}\p{N}"'”’)\]]|\p{Lu}{2})[.!?](?<!\b(?:Rep|Reps|Sen|Sens|Gov|Lt|Gen|Mr|Mrs|Ms|Dr|St|Jr|Sr|Rev|Sgt|No|Inc|Co|Corp|vs)\.)["'”’)\]]?(?:\s|$)/u;
const BLOCK_BREAK = /\n[ \t]*\n/;

// Only blocks (paragraphs) that hold a sentence are quoted, and the bill mention must be in one of them:
// a heading that names the bill next to an unrelated sentence is not a quote (PR #6 review).
export function storyQuote(snippet: string, focus?: string): string | null {
  const sentences = snippet.split(BLOCK_BREAK).filter((block) => SENTENCE_ENDING.test(block.trim()));
  if (sentences.length === 0 || (focus && !sentences.some((block) => block.includes(focus)))) return null;
  return shortQuote(sentences.join(" "), focus);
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
