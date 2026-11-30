import { describe, expect, it } from "vitest";
import { prepareIndex, searchIndex, words } from "../src/index/search";
import type { IndexedBill } from "../src/index/types";

let n = 0;
const bill = (o: Partial<IndexedBill> = {}): IndexedBill => ({
  billId: `us-119-hr-${++n}`, title: "Plain title", lines: [], subjects: [], sponsorId: null, updated: "2026-01-01", ...o,
});
const filler = (count: number) => Array.from({ length: count }, () => bill({ subjects: ["Filler"], lines: ["Plain filler line"] }));
const none = { policyAreas: [], memberIds: [] };
const ids = (r: { billId: string }[]) => r.map((b) => b.billId);

describe("words", () => {
  it("lower-cases, drops short and stop words, and removes one trailing s", () => {
    expect(words("The PFAS Rules of Programs, glass & bus 2nd")).toEqual(["pfa", "rule", "glass", "bus"]);
  });
});

describe("searchIndex: ranking", () => {
  it('a bill matching "pfas" outranks a bill matching only "water"', () => {
    const water = bill({ billId: "w", subjects: ["Water"], updated: "2026-09-01" });
    const pfas = bill({ billId: "p", subjects: ["Pfas"] });
    const r = searchIndex([water, pfas, ...Array.from({ length: 30 }, () => bill({ subjects: ["Water"] })), ...filler(5)], ["pfas", "water"], none);
    expect(ids(r)[0]).toBe("p");
  });

  it("a heading beats a description line beats nothing for the same word", () => {
    const h = bill({ billId: "h", subjects: ["Zebra"] });
    const l = bill({ billId: "l", lines: ["Zebra"] });
    const r = searchIndex([l, h, bill({ billId: "x" }), ...filler(5)], ["zebra"], none);
    expect(ids(r)).toEqual(["h", "l"]);
  });

  it("a word repeated across keywords counts at most 3 times", () => {
    const solar = bill({ billId: "s", subjects: ["Solar"] });
    const wind = bill({ billId: "w", subjects: ["Wind"], updated: "2026-05-05" });
    const r = searchIndex([solar, wind, ...filler(5)], ["solar", "solar", "solar", "solar", "solar", "wind", "wind", "wind"], none);
    expect(ids(r)).toEqual(["w", "s"]); // tied at 3 uses each, so the newer first; uncapped, solar would win
  });

  it("multiplies the score when the bill's policy area is requested", () => {
    const a = bill({ billId: "a", subjects: ["Energy"], title: "Drone rules" });
    const b = bill({ billId: "b", subjects: ["Taxation"], title: "Drone rules", updated: "2026-05-05" });
    expect(ids(searchIndex([a, b], ["drone"], none))).toEqual(["b", "a"]);
    expect(ids(searchIndex([a, b], ["drone"], { policyAreas: ["Energy"], memberIds: [] }))).toEqual(["a", "b"]);
  });

  it("a sponsor's bill with a keyword match is lifted above an equal bill", () => {
    const a = bill({ billId: "a", title: "Drone rules", updated: "2026-05-05" });
    const b = bill({ billId: "b", title: "Drone rules", sponsorId: "F000454" });
    expect(ids(searchIndex([a, b], ["drone"], { policyAreas: [], memberIds: ["F000454"] }))).toEqual(["b", "a"]);
  });

  it("a sponsor's bill with no keyword match is returned below the matches, with matched []", () => {
    const hit = bill({ billId: "hit", title: "Drone rules" });
    const s = bill({ billId: "s", title: "Fishing", sponsorId: "F000454" });
    const r = searchIndex([s, hit, ...filler(3)], ["drone"], { policyAreas: [], memberIds: ["F000454"] });
    expect(ids(r)).toEqual(["hit", "s"]);
    expect(r[1]).toMatchObject({ matched: [], sponsorId: "F000454", subjects: [], line: null });
  });

  it("with no keyword match anywhere, a sponsor's bill is still returned", () => {
    const s = bill({ billId: "s", sponsorId: "F000454" });
    expect(ids(searchIndex([s, ...filler(3)], ["zebra"], { policyAreas: [], memberIds: ["F000454"] }))).toEqual(["s"]);
  });

  it("sponsorId is set only for the request's members", () => {
    const s = bill({ billId: "s", title: "Drone rules", sponsorId: "X000001" });
    expect(searchIndex([s], ["drone"], { policyAreas: [], memberIds: ["F000454"] })[0]!.sponsorId).toBeNull();
  });

  it("a bill no keyword touches is not returned", () => {
    expect(searchIndex([bill({ title: "Fishing" }), bill({ title: "Drone rules" })], ["drone"], none)).toHaveLength(1);
  });

  it("returns at most 20, best first, newer first on a tie", () => {
    const many = Array.from({ length: 25 }, (_, i) => bill({ billId: `b${i}`, title: "Drone rules", updated: `2026-01-${String(i + 1).padStart(2, "0")}` }));
    const r = searchIndex(many, ["drone"], none);
    expect(r).toHaveLength(20);
    expect(ids(r)[0]).toBe("b24");
    expect(ids(r)[19]).toBe("b5");
  });

  it("a bill filed under thirty headings does not outrank a bill whose one heading and one line both match", () => {
    const broad = bill({ billId: "broad", subjects: [...Array.from({ length: 29 }, (_, i) => `Heading number ${i}x`), "Budget repair"] });
    const focused = bill({ billId: "focused", subjects: ["Budget repair"], lines: ["Budget repair"] });
    const r = searchIndex([broad, focused, ...filler(10)], ["budget repair"], none);
    expect(ids(r)).toEqual(["focused", "broad"]);
  });
});

describe("searchIndex: matched, subjects, line", () => {
  it("matched lists the keywords that scored, in request order, at exactly half the words rounded up", () => {
    const b = bill({ title: "Solar panels wind turbines" });
    const r = searchIndex([b], ["wind farms", "solar storage grid", "zebra", "solar panels"], none);
    // "wind farms": 1 of 2 (half) yes; "solar storage grid": 1 of 3 (need 2) no; "zebra" no; "solar panels" 2 of 2.
    expect(r[0]!.matched).toEqual(["wind farms", "solar panels"]);
  });

  it("a keyword of only stop words matches nothing", () => {
    expect(searchIndex([bill({ title: "Drone rules" })], ["the act", "drone"], none)[0]!.matched).toEqual(["drone"]);
  });

  it("a heading sharing one word of a two-word keyword is not listed", () => {
    const b = bill({ subjects: ["Health care", "Public health"], title: "Rural health clinics" });
    const r = searchIndex([b], ["rural health"], none);
    expect(r[0]!.subjects).toEqual([]);
  });

  it("a heading containing every word of a keyword is listed, in the bill's heading order, at most 3", () => {
    const b = bill({ subjects: ["Water quality", "Dogs", "Clean water", "Water supply", "Water rights", "Rivers"] });
    const r = searchIndex([b], ["water", "dogs"], none);
    expect(r[0]!.subjects).toEqual(["Water quality", "Dogs", "Clean water"]);
  });

  it("the policy area is listed only if it passes the same test, even when requested", () => {
    const b = bill({ subjects: ["Energy", "Solar power"], title: "Solar rules" });
    const r = searchIndex([b], ["solar"], { policyAreas: ["Energy"], memberIds: [] });
    expect(r[0]!.subjects).toEqual(["Solar power"]);
  });

  it("a bill can rank first with subjects []", () => {
    const r = searchIndex([bill({ title: "Drone rules" })], ["drone"], none);
    expect(r[0]).toMatchObject({ matched: ["drone"], subjects: [] });
  });

  it("line is the description line with the highest summed idf of the query words it holds", () => {
    const b = bill({ lines: ["Cleans up water", "Cleans up pfas", "Dogs"] });
    const others = Array.from({ length: 20 }, () => bill({ lines: ["Water"] }));
    expect(searchIndex([b, ...others], ["water", "pfas"], none)[0]).toMatchObject({ billId: b.billId, line: "Cleans up pfas" });
  });

  it("line is null when no line holds a query word", () => {
    expect(searchIndex([bill({ title: "Drone rules", lines: ["Other"] })], ["drone"], none)[0]!.line).toBeNull();
  });

  it("source is index", () => {
    expect(searchIndex([bill({ title: "Drone rules" })], ["drone"], none)[0]!.source).toBe("index");
  });
});

describe("prepareIndex", () => {
  it("is reused for the same loaded index and rebuilt for a new one", () => {
    const a = [bill()];
    expect(prepareIndex(a)).toBe(prepareIndex(a));
    expect(prepareIndex([...a])).not.toBe(prepareIndex(a));
  });
});
