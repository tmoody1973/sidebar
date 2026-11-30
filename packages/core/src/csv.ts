// CSV writer for local downloads (docket, privacy ledger). RFC 4180 quoting, CRLF, UTF-8 BOM so spreadsheets read accents.
const BOM = "﻿";
const FORMULA_START = /^[=+\-@\t\r]/;

function cell(value: string): string {
  // A cell a spreadsheet could run as a formula gets a leading apostrophe.
  const safe = FORMULA_START.test(value) ? `'${value}` : value;
  return /[",\r\n]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
}

export function toCsv(rows: readonly (readonly string[])[]): string {
  return BOM + rows.map((row) => row.map(cell).join(",") + "\r\n").join("");
}
