import { describe, expect, it } from "vitest";
import { toCsv } from "../src/csv";

const BOM = "﻿";

describe("toCsv", () => {
  it("writes a BOM, CRLF line ends and a final CRLF, quoting cells with commas", () => {
    expect(toCsv([["Bill", "Title"], ["H.R. 1", "A, B"]])).toBe(`${BOM}Bill,Title\r\nH.R. 1,"A, B"\r\n`);
  });
  it("doubles inner quotes and quotes cells holding a line break", () => {
    expect(toCsv([['Say "hi"', "a\nb", "a\rb"]])).toBe(`${BOM}"Say ""hi""","a\nb","a\rb"\r\n`);
  });
  it("guards spreadsheet formulas with a leading apostrophe", () => {
    expect(toCsv([["=SUM(A1)", "-5", "+1", "@x", "\tx"]])).toBe(`${BOM}'=SUM(A1),'-5,'+1,'@x,'\tx\r\n`);
  });
  it("leaves a plain cell and an empty cell alone", () => {
    expect(toCsv([["plain", ""]])).toBe(`${BOM}plain,\r\n`);
  });
});
