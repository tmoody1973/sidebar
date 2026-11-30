import { describe, expect, it } from "vitest";

const lum = (hex: string) => {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
};
const ratio = (a: string, b: string) => {
  const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x);
  return (hi! + 0.05) / (lo! + 0.05);
};

// Every text/background pair the shell, docket and ledger use (colours from the design files).
const PAIRS: [string, string][] = [
  ["#475467", "#FFFFFF"],
  ["#344054", "#FFFFFF"],
  ["#475467", "#F6F7F9"],
  ["#163BA6", "#E3ECFF"],
  ["#0B6B50", "#E3F4EE"],
  ["#7A3A05", "#FDF0E1"],
  ["#344054", "#F0F2F5"],
  ["#475467", "#F0F2F5"],
  ["#D0D5DD", "#101828"],
  ["#FFFFFF", "#101828"],
  ["#FFFFFF", "#1F4FD8"],
  ["#B42318", "#FFFFFF"],
];

describe("design colour pairs", () => {
  it.each(PAIRS)("%s on %s is at least 4.5:1", (fg, bg) => {
    expect(ratio(fg, bg)).toBeGreaterThanOrEqual(4.5);
  });
});
