// Names stay on the device (decision 022): which words of a named lawmaker's name may never be sent as a search word.
// One tokenizer serves the name, the search phrases and the story words, so they cannot drift apart.
// Over-blocking costs recall; a leaked name breaks a promise.

/** Lower-cased, accents stripped, split on every run that is not a letter or a number ("Ocasio‑Cortez" → ocasio, cortez). */
export const words = (s: string): string[] =>
  s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().split(/[^\p{L}\p{N}]+/u).filter(Boolean);

const HONORIFICS = new Set(["rep", "sen", "representative", "senator", "mr", "mrs", "ms", "dr", "hon"]);
const SUFFIXES = new Set(["jr", "sr", "ii", "iii", "iv"]);
const PARTY_TAG = /^\(?[DRI]-/i; // "D-Ill.", "(R-Wis.)"
// Everything from the first comma, parenthesis, " of " or possessive on is a tag ("Rep. Foster (D-Ill.)",
// "Sen. Baldwin, D-Wis.", "Rep. Foster of Illinois", "Rep. Foster's office"). In a surname-first name ("FOSTER, Bill") the
// part kept is the surname alone, blocked whole below. "O'Sullivan" is not a possessive: no word ends at its "s".
const TAG_START = /,|\(|\sof\s|['’]s(?![\p{L}\p{N}])/iu;
// Two people in one string ("Rep. Foster and Sen. Baldwin") are treated one at a time.
const BETWEEN_PEOPLE = /\s+(?:and|&)\s+|;/i;
// A particle that opens a surname ("Van Hollen", "de la Cruz") is part of it, not a first name.
const PARTICLES = new Set(["van", "von", "de", "del", "della", "di", "da", "la", "le", "der", "den", "st"]);

/** The words of a lawmaker's name that no search phrase may contain. Never throws; an empty name blocks nothing. */
export function blockedWords(names: string): string[] {
  return [...new Set(names.split(BETWEEN_PEOPLE).flatMap(blockedInOne))];
}

function blockedInOne(raw: string): string[] {
  // A bracketed part is a nickname or a tag wherever it sits ("Rep. Pat (P.J.) Smith", "(D-Ill.) Bill Foster"): take it
  // out, so it never ends the name before the surname. An unclosed bracket still ends the name (TAG_START).
  const name = raw.replace(/\([^()]*\)/g, " ");
  const cut = TAG_START.exec(name);
  const kept = cut ? name.slice(0, cut.index) : name;
  // A cut that leaves no word ("(D-Ill.) Foster") would block nothing: keep the whole name instead.
  const tokens = (words(kept).length > 0 ? kept : name).trim().split(/\s+/).filter((x) => words(x).length > 0);
  let first = 0;
  let end = tokens.length;
  while (end - first > 1 && words(tokens[first]!).every((w) => HONORIFICS.has(w))) first++;
  // ponytail: suffixes and party tags are dropped in one loop, so "Smith Jr. D-Ill." still reduces to the surname.
  while (end - first > 1 && (PARTY_TAG.test(tokens[end - 1]!) || words(tokens[end - 1]!).every((w) => SUFFIXES.has(w)))) end--;
  const t = tokens.slice(first, end);
  // One token left: it is the surname, every part blocked. Otherwise every token after the first (a first name stays
  // usable), unless that first token is a surname particle, which is blocked with the rest.
  const firstIsName = t.length > 1 && !words(t[0]!).every((w) => PARTICLES.has(w));
  return (firstIsName ? t.slice(1) : t).flatMap(words).filter((x) => x.length >= 2);
}
