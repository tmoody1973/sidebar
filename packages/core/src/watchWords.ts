// The words of a topic watch: what a reader may type, and what the server accepts. One module for both sides.
import type { Member } from "./members";
import { STOP_WORDS } from "./fit";

/** One search phrase: no quotes, colons or parentheses, nothing that changes a search query. Also the related search's rule. */
export const SEARCH_PHRASE = /^[\p{L}\p{N}][\p{L}\p{N} '’-]{0,39}$/u;

export type WatchPlace = "us" | "wi";
export type WatchWhere = "both" | "us" | "wi";

export const MAX_WATCH_PHRASES = 5;
export const MAX_PHRASE_LENGTH = 40;
export const WHERE_LABEL: Record<WatchWhere, string> = { both: "Congress and Wisconsin", us: "Congress", wi: "Wisconsin" };

export const placesOf = (w: WatchWhere): WatchPlace[] => (w === "both" ? ["us", "wi"] : [w]);

/** Words that carry no subject on their own; the bill index drops them too (functions/src/index/search.ts). */
export const FUNCTION_WORDS = new Set([
  "a", "an", "as", "at", "be", "by", "do", "he", "if", "in", "is", "it", "me", "my", "no", "of", "on", "or", "so", "to", "up", "us", "we",
  "all", "and", "any", "are", "but", "can", "did", "for", "had", "has", "her", "him", "his", "how", "its", "may", "nor", "not", "off",
  "our", "out", "own", "per", "she", "the", "too", "was", "who", "why", "yet", "you", "act", "acts", "bill", "bills",
]);

export const hasContentWord = (phrase: string): boolean =>
  (phrase.toLowerCase().match(/[a-z0-9]+/g) ?? []).some((w) => w.length > 1 && !STOP_WORDS.has(w) && !FUNCTION_WORDS.has(w));

const HONORIFICS = new Set(["sen", "senator", "rep", "representative", "congressman", "congresswoman"]);
const tokens = (s: string): string[] => s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().split(/[^\p{L}\p{N}]+/u).filter(Boolean);

/** True when the phrase holds an honorific, or a member's first name or nickname followed by their surname. */
export function lawmakerNameIn(phrase: string, members: readonly Member[]): boolean {
  const t = tokens(phrase);
  if (t.some((w) => HONORIFICS.has(w))) return true;
  const pairs = new Set(
    members.flatMap((m) => [m.first, ...(m.nickname ? [m.nickname] : [])].map((f) => `${tokens(f).join(" ")}|${tokens(m.last).join(" ")}`)),
  );
  return t.slice(1).some((last, i) => pairs.has(`${t[i]}|${last}`));
}

export type ParsedWatchWords = { ok: true; keywords: string[] } | { ok: false; message: string };

export function parseWatchKeywords(text: string, members: readonly Member[]): ParsedWatchWords {
  const phrases = text.split(",").map((p) => p.trim()).filter(Boolean);
  const keywords = phrases.filter((p, i) => phrases.findIndex((o) => o.toLowerCase() === p.toLowerCase()) === i);
  if (keywords.length === 0) return { ok: false, message: "Enter a few words about an issue, such as school funding." };
  if (keywords.length > MAX_WATCH_PHRASES) return { ok: false, message: "Use at most five phrases, separated by commas." };
  for (const p of keywords) {
    if (p.length > MAX_PHRASE_LENGTH) return { ok: false, message: `"${p.slice(0, 20)}…" is too long. Keep each phrase under 40 characters.` };
    if (lawmakerNameIn(p, members)) return { ok: false, message: `"${p}" looks like a lawmaker's name. Topic watches follow issues, not people.` };
    if (!SEARCH_PHRASE.test(p)) return { ok: false, message: `"${p}" can use only letters, numbers, spaces, hyphens and apostrophes.` };
    if (!hasContentWord(p)) return { ok: false, message: `"${p}" has no topic word. Add a word about the issue, such as housing.` };
  }
  return { ok: true, keywords };
}

/** "Rent increases and tenant notice": the phrases, first letter capitalised. */
export function watchName(keywords: readonly string[]): string {
  const joined = keywords.length > 1 ? `${keywords.slice(0, -1).join(", ")} and ${keywords[keywords.length - 1]}` : (keywords[0] ?? "");
  return joined.charAt(0).toUpperCase() + joined.slice(1);
}
