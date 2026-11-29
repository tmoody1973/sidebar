// A Congress or Wisconsin session the sentences themselves state. Code reads it, not the model: the on-device
// model's session guesses were junk in every 2026-11-29 probe (2026, or "118" for a Wisconsin bill), and the
// pipeline only ever trusted a number the sentences contained. Two different numbers: no guess.
// The number may belong to a neighbouring bill ("a similar measure passed in the 118th Congress"), so the
// pipeline treats a stated session that differs from the story's date as a guess (strict gate, then the date).
const CONGRESS = /\b(\d{2,3})(?:st|nd|rd|th)\s+Congress\b/gi;
const WI_SESSION = /\b((?:19|20)\d\d)(?:\s?[–-]\s?\d{2,4})?\s+(?:(?:Wisconsin\s+)?Legislature|(?:legislative\s+)?session)\b/gi;
// The Legislature's own citation form: "2023 Assembly Bill 50", "2021 SB 12".
const WI_CITATION = /\b((?:19|20)\d\d)\s+(?:(?:Assembly|Senate)\s+(?:Bill|Joint\s+Resolution)|AB|SB|AJR|SJR)\s+\d+/gi;

export function statedSession(snippet: string, jurisdiction: "us" | "wi"): number | null {
  const found = new Set<number>();
  if (jurisdiction === "us") {
    for (const m of snippet.matchAll(CONGRESS)) found.add(Number(m[1]));
    const [n] = [...found];
    return found.size === 1 && n! >= 93 && n! <= 130 ? n! : null;
  }
  for (const re of [WI_SESSION, WI_CITATION]) for (const m of snippet.matchAll(re)) found.add(Number(m[1]));
  const [n] = [...found];
  return found.size === 1 && n! % 2 === 1 ? n! : null;
}
