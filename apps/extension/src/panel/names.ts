// Names stay on the device (decision 022): which words of a named lawmaker's name may never be sent as a search word.
// One tokenizer serves the name, the search phrases and the story words, so they cannot drift apart.
// Over-blocking costs recall; a leaked name breaks a promise.

/** Lower-cased, accents stripped, split on every run that is not a letter or a number ("Ocasio‑Cortez" → ocasio, cortez). */
export const words = (s: string): string[] =>
  s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().split(/[^\p{L}\p{N}]+/u).filter(Boolean);

const HONORIFICS = new Set(["rep", "reps", "sen", "sens", "representative", "senator", "mr", "mrs", "ms", "dr", "hon"]);
const SUFFIXES = new Set(["jr", "sr", "ii", "iii", "iv"]);
const PARTY_TAG = /^\(?[DRI]-/i; // "D-Ill.", "(R-Wis.)"
// Everything from an unclosed bracket, " of " or a possessive on is a tag ("Rep. Foster of Illinois",
// "Rep. Foster's office"). "O'Sullivan" is not a possessive: no word ends at its "s".
const TAG_START = /\(|\sof\s|['’]s(?![\p{L}\p{N}])/iu;
// Several people in one string are treated one at a time: "Rep. Foster and Sen. Baldwin", "Baldwin, Johnson; Moore".
// A comma also sets off a tag ("Sen. Baldwin, D-Wis.") or a surname ("FOSTER, Bill"): each part is read as a name of
// its own, which can only block more.
const BETWEEN_PEOPLE = /\s+(?:and|&)\s+|[;,]/i;
// A particle that opens a surname ("Van Hollen", "de la Cruz") is part of it, not a first name.
const PARTICLES = new Set(["van", "von", "de", "del", "della", "di", "da", "la", "le", "der", "den", "st"]);

/**
 * The words of a lawmaker's name that no search phrase may contain. Never throws; an empty name blocks nothing.
 * isFirstName: whether a word is a known first name (the member roster's). The first word of a name is left usable
 * only when it is one, so "Rep. Wasserman Schultz" blocks both words while "Rep. Bill Foster" still allows "AI bill".
 * Without a roster every first word is taken as a first name.
 */
export function blockedWords(names: string, isFirstName: (word: string) => boolean = () => true): string[] {
  // A bracketed part is a nickname or a tag wherever it sits ("Rep. Pat (P.J.) Smith", "(D-Ill.) Bill Foster"): take it
  // out, so it never ends the name before the surname. An unclosed bracket still ends the name (TAG_START).
  const flat = names.replace(/\([^()]*\)/g, " ");
  return [...new Set(flat.split(BETWEEN_PEOPLE).flatMap((part) => blockedInOne(part, isFirstName)))];
}

function blockedInOne(name: string, isFirstName: (word: string) => boolean): string[] {
  const cut = TAG_START.exec(name);
  const kept = cut ? name.slice(0, cut.index) : name;
  // A cut that leaves no word would block nothing: keep the whole part instead.
  const tokens = (words(kept).length > 0 ? kept : name).trim().split(/\s+/).filter((x) => words(x).length > 0);
  // A part that is only a party tag ("D-Ill.") or only a suffix ("Jr.") names nobody.
  if (tokens.every((x) => PARTY_TAG.test(x) || words(x).every((w) => SUFFIXES.has(w)))) return [];
  let first = 0;
  let end = tokens.length;
  while (end - first > 1 && words(tokens[first]!).every((w) => HONORIFICS.has(w))) first++;
  // ponytail: suffixes and party tags are dropped in one loop, so "Smith Jr. D-Ill." still reduces to the surname.
  while (end - first > 1 && (PARTY_TAG.test(tokens[end - 1]!) || words(tokens[end - 1]!).every((w) => SUFFIXES.has(w)))) end--;
  const t = tokens.slice(first, end);
  // One token left: it is the surname, every part blocked. Otherwise every token after the first, and the first too
  // unless it is a known first name (a surname particle or the first half of a two-word surname is blocked with the rest).
  const head = words(t[0] ?? "");
  const firstIsName = t.length > 1 && !head.every((w) => PARTICLES.has(w)) && head.every(isFirstName);
  return (firstIsName ? t.slice(1) : t).flatMap(words).filter((x) => x.length >= 2);
}
