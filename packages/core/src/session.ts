// A Congress or Wisconsin session the sentences themselves state. Code reads it, not the model: the on-device
// model's session guesses were junk in every 2026-11-29 probe (2026, or "118" for a Wisconsin bill), and the
// pipeline only ever trusted a number the sentences contained. Two different numbers: no guess.
const CONGRESS = /\b(\d{2,3})(?:st|nd|rd|th)\s+Congress\b/gi;
const WI_SESSION = /\b((?:19|20)\d\d)(?:\s?[–-]\s?\d{2,4})?\s+(?:(?:Wisconsin\s+)?Legislature|(?:legislative\s+)?session)\b/gi;

export function statedSession(snippet: string, jurisdiction: "us" | "wi"): number | null {
  const found = new Set<number>();
  if (jurisdiction === "us") {
    for (const m of snippet.matchAll(CONGRESS)) found.add(Number(m[1]));
    const [n] = [...found];
    return found.size === 1 && n! >= 93 && n! <= 130 ? n! : null;
  }
  for (const m of snippet.matchAll(WI_SESSION)) found.add(Number(m[1]));
  const [n] = [...found];
  return found.size === 1 && n! % 2 === 1 ? n! : null;
}
