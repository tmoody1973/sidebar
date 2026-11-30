import { describe, expect, it, vi } from "vitest";
import { loadIndex, prepareIndex, searchIndex, words } from "../src/index/search";
import type { IndexedBill } from "../src/index/types";

let n = 0;
const bill = (o: Partial<IndexedBill> = {}): IndexedBill => ({
  billId: `us-119-hr-${++n}`, title: "Plain title", lines: [], subjects: [], sponsorId: null, updated: "2026-01-01", ...o,
});
const filler = (count: number) => Array.from({ length: count }, () => bill({ subjects: ["Filler"], lines: ["Plain filler line"] }));
const none = { policyAreas: [], memberIds: [] };
const ids = (r: { billId: string }[]) => r.map((b) => b.billId);

describe("searchIndex exclude", () => {
  it("drops excluded bills before the top-20 cut, so a lower-ranked bill takes a freed place", () => {
    const bills = Array.from({ length: 22 }, (_, i) => bill({ billId: `us-119-s-${String(i + 1).padStart(3, "0")}`, title: "School funding formula" }));
    const all = searchIndex(bills, ["school funding"], none);
    expect(all).toHaveLength(20);
    const excluded = new Set(all.map((r) => r.billId));
    const rest = searchIndex(bills, ["school funding"], { ...none, exclude: excluded });
    expect(rest.map((r) => r.billId)).toEqual(["us-119-s-021", "us-119-s-022"]);
  });
  it("changes nothing when no exclude set is given", () => {
    const bills = [bill({ title: "School funding formula" }), bill({ title: "School funding formula" })];
    expect(searchIndex(bills, ["school funding"], none)).toHaveLength(2);
  });
});

describe("words", () => {
  it("lower-cases, drops one-character, function and stop words, and removes one trailing s", () => {
    // "2nd" is kept: tokens are runs of ASCII letters and digits, no longer only those starting with a letter.
    expect(words("The PFAS Rules of Programs, glass & bus 2nd")).toEqual(["pfa", "rule", "glass", "bus", "2nd"]);
  });

  it("keeps two-letter words and numbers: AI, UW, EV, 702, 12", () => {
    expect(words("AI regulation")).toEqual(["ai", "regulation"]);
    expect(words("UW tuition")).toEqual(["uw", "tuition"]);
    expect(words("EV chargers")).toEqual(["ev", "charger"]);
    expect(words("K-12 funding")).toEqual(["12", "funding"]);
    expect(words("Section 702")).toEqual(["section", "702"]);
  });

  it("drops function words, single characters, and never clips an s from a number or a short word", () => {
    expect(words("the grid")).toEqual(["grid"]);
    expect(words("U.S. tariffs")).toEqual(["tariff"]);
    expect(words("acts and bills of the us")).toEqual([]);
    expect(words("gas bus class 1990s 2026")).toEqual(["gas", "bus", "class", "1990", "2026"]);
  });
});

describe("searchIndex: short words and numbers", () => {
  it('"AI regulation" finds the bill that says "artificial intelligence (AI)" and ranks it above one that only says "regulation"', () => {
    const ai = bill({ billId: "z-ai", lines: ["Studies artificial intelligence (AI) in banking"] });
    const reg = bill({ billId: "a-reg", lines: ["Regulation of widgets"], updated: "2026-09-09" });
    const regs = Array.from({ length: 10 }, () => bill({ lines: ["Regulation of gadgets"] }));
    const r = searchIndex([reg, ai, ...regs, ...filler(5)], ["AI regulation"], none);
    expect(ids(r)[0]).toBe("z-ai");
    expect(ids(searchIndex([ai, ...filler(5)], ["AI"], none))).toEqual(["z-ai"]);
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
    // The line bill's id sorts first, so a tie on score would put it first: only heading 3 > line 2 gives this order.
    const h = bill({ billId: "z-head", subjects: ["Zebra"] });
    const l = bill({ billId: "a-line", lines: ["Zebra"] });
    const r = searchIndex([l, h, bill({ billId: "x" }), ...filler(5)], ["zebra"], none);
    expect(ids(r)).toEqual(["z-head", "a-line"]);
  });

  it("a title word counts the same as a description-line word (2 each)", () => {
    const pair = (aDate: string, bDate: string) => [
      bill({ billId: "a", title: "Zebra rule", lines: ["Plain"], updated: aDate }),
      bill({ billId: "b", title: "Plain rule", lines: ["Zebra"], updated: bDate }),
    ];
    // Identical bags if title weight equals line weight: a tie, so the newer bill is first, both ways round.
    expect(ids(searchIndex(pair("2026-01-01", "2026-02-02"), ["zebra"], none))).toEqual(["b", "a"]);
    expect(ids(searchIndex(pair("2026-02-02", "2026-01-01"), ["zebra"], none))).toEqual(["a", "b"]);
  });

  it("a word repeated across keywords counts at most 3 times", () => {
    const solar = bill({ billId: "s", subjects: ["Solar"] });
    const wind = bill({ billId: "w", subjects: ["Wind"], updated: "2026-05-05" });
    const r = searchIndex([solar, wind, ...filler(5)], ["solar", "solar", "solar", "solar", "solar", "wind", "wind", "wind"], none);
    expect(ids(r)).toEqual(["w", "s"]); // tied at 3 uses each, so the newer first; uncapped, solar would win
  });

  it("the repeat cap is 3 uses: three uses beat two, though the two-use bill is newer", () => {
    const solar = bill({ billId: "s", subjects: ["Solar"] });
    const wind = bill({ billId: "w", subjects: ["Wind"], updated: "2026-05-05" });
    const r = searchIndex([solar, wind, ...filler(5)], ["solar", "solar", "solar", "wind", "wind"], none);
    expect(ids(r)).toEqual(["s", "w"]);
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

  it("a sponsor's bill with no keyword match is returned with matched []", () => {
    const hit = bill({ billId: "hit", title: "Drone rules" });
    const s = bill({ billId: "a-s", title: "Fishing", sponsorId: "F000454" });
    const r = searchIndex([s, hit, ...filler(3)], ["drone"], { policyAreas: [], memberIds: ["F000454"] });
    expect(ids(r)).toEqual(["hit", "a-s"]);
    expect(r[1]).toMatchObject({ matched: [], sponsorId: "F000454", subjects: [], line: null });
  });

  it("the sponsor bonus is 0.25 x the best score: above a bill at 0.2 x best, below one at 0.3 x best", () => {
    const pad = (n: number) => Array.from({ length: n }, (_, i) => `padword${i}x`).join(" ");
    // Calibrated: x scores 0.295 x best, y scores 0.207 x best (same query, lines padded to lengthen the record).
    const best = bill({ billId: "best", subjects: ["Zebra", "Yak"] });
    const x = bill({ billId: "x", lines: [`Zebra ${pad(3)}`] });
    const y = bill({ billId: "y", lines: [`Zebra ${pad(9)}`] });
    const s = bill({ billId: "s", sponsorId: "F000454" });
    const r = searchIndex([best, x, y, s, ...Array.from({ length: 6 }, () => bill({ subjects: ["Filler"] }))], ["zebra", "yak"], { policyAreas: [], memberIds: ["F000454"] });
    expect(ids(r)).toEqual(["best", "x", "s", "y"]);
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
    // Same tf for both words in both bills (heading 3 + line 2 = 5), so only the record length differs.
    // The broad bill's id sorts first: with no length normalisation the tie would put it first.
    const broad = bill({ billId: "a-broad", subjects: [...Array.from({ length: 29 }, (_, i) => `Heading number ${i}x`), "Budget repair"], lines: ["Budget repair"] });
    const focused = bill({ billId: "z-focused", subjects: ["Budget repair"], lines: ["Budget repair"] });
    const r = searchIndex([broad, focused, ...filler(10)], ["budget repair"], none);
    expect(ids(r)).toEqual(["z-focused", "a-broad"]);
  });
});

describe("searchIndex: matched, subjects, line", () => {
  it("matched lists, in request order, only the keywords whose every content word is in the record", () => {
    const b = bill({ title: "Solar panels wind turbines", lines: ["Grid storage"] });
    const r = searchIndex([b], ["wind farms", "solar storage grid", "zebra", "solar panels", "the act"], none);
    // "wind farms": 1 of 2, no; "solar storage grid": 3 of 3 across title and line, yes; "zebra" no; "solar panels" 2 of 2;
    // "the act" has no content word, so it can never be matched.
    expect(r[0]!.matched).toEqual(["solar storage grid", "solar panels"]);
  });

  it("a keyword of only stop words matches nothing", () => {
    expect(searchIndex([bill({ title: "Drone rules" })], ["the act", "drone"], none)[0]!.matched).toEqual(["drone"]);
  });

  it("a heading sharing one word of a two-word keyword is not listed", () => {
    const b = bill({ subjects: ["Health care", "Public health"], title: "Rural health clinics" });
    const r = searchIndex([b], ["rural health"], none);
    expect(r[0]!.subjects).toEqual([]);
  });

  it("a heading containing every word of a two-word keyword is listed, in the bill's heading order, at most 3", () => {
    const b = bill({ subjects: ["Water quality", "Dog parks", "Quality of drinking water", "Water quality standards", "Water rights", "Rivers"] });
    const r = searchIndex([b], ["water quality", "dog parks"], none);
    expect(r[0]!.subjects).toEqual(["Water quality", "Dog parks", "Quality of drinking water"]);
  });

  it("a two-word keyword whose both words are in a heading lists it", () => {
    const b = bill({ subjects: ["Taxation", "Interest, dividends, interest rates"], title: "Interest Rates on Late Taxes Act" });
    expect(searchIndex([b], ["interest rates"], none)[0]!.subjects).toEqual(["Interest, dividends, interest rates"]);
  });

  it("a keyword with one content word lists no heading, however many headings hold it", () => {
    const b = bill({ subjects: ["Housing", "Housing finance and home ownership"], title: "Housing rules" });
    expect(searchIndex([b], ["housing"], none)[0]!.subjects).toEqual([]);
    const grid = bill({ subjects: ["Electric grid"], title: "Grid rules" });
    expect(searchIndex([grid], ["the grid"], none)[0]!.subjects).toEqual([]);
  });

  it("a keyword reduced to one content word by stop-word removal lists no heading", () => {
    const health = bill({ subjects: ["Health", "Public health"], title: "Health clinics" });
    expect(searchIndex([health], ["public health"], none)[0]!.subjects).toEqual([]);
    const taxes = bill({ subjects: ["Transfer and inheritance taxes"], title: "School Freedom Act of 2026", lines: ["State taxes"] });
    expect(searchIndex([taxes], ["state taxes"], none)[0]!.subjects).toEqual([]);
  });

  it("a policy area is never a matched heading, whatever the phrase; a subject term holding the phrase still is", () => {
    const b = bill({ subjects: ["Environmental Protection", "Environmental protection funding"], title: "Environmental Health Restoration Act" });
    const r = searchIndex([b], ["environmental protection"], { policyAreas: ["Environmental Protection"], memberIds: [] });
    expect(r[0]!.subjects).toEqual(["Environmental protection funding"]);
    const area = bill({ subjects: ["Environmental Protection"], title: "Plain" });
    expect(searchIndex([area], ["environmental protection"], none)[0]!.subjects).toEqual([]);
  });

  it("the policy area still ranks: its heading words score and the requested-area boost applies", () => {
    const a = bill({ billId: "a", subjects: ["Environmental Protection"] });
    const b = bill({ billId: "b", subjects: ["Energy"], lines: ["Environmental protection"], updated: "2026-05-05" });
    expect(ids(searchIndex([a, b, ...filler(5)], ["environmental protection"], none))).toEqual(["a", "b"]); // heading 3 beats line 2
    const c = bill({ billId: "c", subjects: ["Energy"], title: "Drone rules", updated: "2026-05-05" });
    const e = bill({ billId: "e", subjects: ["Environmental Protection"], title: "Drone rules" });
    expect(ids(searchIndex([c, e], ["drone"], { policyAreas: ["Environmental Protection"], memberIds: [] }))).toEqual(["e", "c"]);
  });

  it("the policy area is listed only if it passes the same test, even when requested", () => {
    const b = bill({ subjects: ["Energy", "Solar power"], title: "Solar power rules" });
    const r = searchIndex([b], ["solar power"], { policyAreas: ["Energy"], memberIds: [] });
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

describe("loadIndex", () => {
  const HOUR = 3_600_000;
  const T0 = Date.parse("2026-11-28T12:00:00Z");
  const one = [bill()];

  it("two simultaneous calls on a cold cache cause exactly one read", async () => {
    let finish!: (v: { builtAt: number; bills: IndexedBill[] }) => void;
    const read = vi.fn(() => new Promise<{ builtAt: number; bills: IndexedBill[] }>((r) => { finish = r; }));
    const store = { read };
    const a = loadIndex(store, "us-119", T0);
    const b = loadIndex(store, "us-119", T0);
    finish({ builtAt: T0 - HOUR, bills: one });
    expect(await a).toBe(one);
    expect(await b).toBe(one);
    expect(read).toHaveBeenCalledTimes(1);
  });

  it("a failed shared read clears the slot, so the next request after 5 minutes reads again", async () => {
    const read = vi.fn(async () => { throw new Error("down"); });
    const store = { read };
    expect(await Promise.all([loadIndex(store, "us-119", T0), loadIndex(store, "us-119", T0)])).toEqual([null, null]);
    expect(read).toHaveBeenCalledTimes(1);
    await loadIndex(store, "us-119", T0 + 4 * 60_000);
    expect(read).toHaveBeenCalledTimes(1);
    await loadIndex(store, "us-119", T0 + 6 * 60_000);
    expect(read).toHaveBeenCalledTimes(2);
  });

  it("an equal builtAt on re-read keeps the same tokenised copy", async () => {
    const first = [bill()];
    const read = vi.fn()
      .mockResolvedValueOnce({ builtAt: T0 - HOUR, bills: first })
      .mockResolvedValueOnce({ builtAt: T0 - HOUR, bills: [...first] });
    const store = { read };
    expect(await loadIndex(store, "us-119", T0)).toBe(first);
    expect(await loadIndex(store, "us-119", T0 + 61 * 60_000)).toBe(first);
    expect(read).toHaveBeenCalledTimes(2);
  });

  it("a failed re-read keeps serving a copy under 72 hours old, retries after 5 minutes", async () => {
    const read = vi.fn()
      .mockResolvedValueOnce({ builtAt: T0 - 10 * HOUR, bills: one })
      .mockRejectedValueOnce(new Error("down"))
      .mockResolvedValueOnce({ builtAt: T0 - 10 * HOUR, bills: one });
    const store = { read };
    await loadIndex(store, "us-119", T0);
    expect(await loadIndex(store, "us-119", T0 + 61 * 60_000)).toBe(one);
    expect(await loadIndex(store, "us-119", T0 + 63 * 60_000)).toBe(one);
    expect(read).toHaveBeenCalledTimes(2);
    expect(await loadIndex(store, "us-119", T0 + 67 * 60_000)).toBe(one);
    expect(read).toHaveBeenCalledTimes(3);
  });

  it("a null re-read also keeps the copy", async () => {
    const read = vi.fn().mockResolvedValueOnce({ builtAt: T0 - 10 * HOUR, bills: one }).mockResolvedValueOnce(null);
    const store = { read };
    await loadIndex(store, "us-119", T0);
    expect(await loadIndex(store, "us-119", T0 + 61 * 60_000)).toBe(one);
  });

  it("a failed re-read does not keep a copy that is 72 hours old or more", async () => {
    const read = vi.fn().mockResolvedValueOnce({ builtAt: T0 - 71.5 * HOUR, bills: one }).mockRejectedValueOnce(new Error("down"));
    const store = { read };
    expect(await loadIndex(store, "us-119", T0)).toBe(one);
    expect(await loadIndex(store, "us-119", T0 + 61 * 60_000)).toBeNull();
  });
});
