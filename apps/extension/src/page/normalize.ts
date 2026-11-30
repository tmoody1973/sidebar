// How phrases are compared with page text, on both sides of the match. Page-side bundle: no imports.

const INVISIBLE = /[­​-‍﻿]/g;
const WHITESPACE = /\s+/g; // \s includes U+00A0

/** Drops soft hyphens and zero-width characters, turns every whitespace run into one space, trims. */
export function normalizeForMatch(s: string): string {
  return s.replace(INVISIBLE, "").replace(WHITESPACE, " ").trim();
}

export const isInvisible = (ch: string): boolean => ch === "­" || (ch >= "​" && ch <= "‍") || ch === "﻿";
export const isSpace = (ch: string): boolean => /\s/.test(ch);
