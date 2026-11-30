import { readFileSync } from "node:fs";
import { join } from "node:path";
import { beforeEach, describe, expect, it } from "vitest";
import { createLedger, memoryStore, POLICY_AREAS } from "@sidebar/core";
import { DEFAULT_AI_CONFIG as C } from "../src/config";
import { makeReader, type Ask } from "../src/reader";
import { setState } from "../src/state";

// The engine reaches no model: a fake ask records each question and plays back queued answers.
type Sent = { prompt: string; schema: unknown; task: string };
let sent: Sent[] = [];
let answers: string[] = [];
const ask: Ask = async (input) => {
  sent = [...sent, input];
  return answers.shift() ?? "not json";
};
const queue = (...xs: unknown[]) => {
  answers = xs.map((x) => (typeof x === "string" ? x : JSON.stringify(x)));
};

beforeEach(() => {
  sent = [];
  answers = [];
  setState({ ai: {} as never, ledger: createLedger(memoryStore()), config: C });
});

describe("reader engine, fitsPerAsk 'one' (today's on-device behaviour)", () => {
  const reader = makeReader(ask, { fitsPerAsk: "one" });

  it("checkCandidates sends today's prompt character for character, once", async () => {
    queue({ kinds: ["US bill", "nope"] });
    const checks = await reader.checkCandidates({
      items: [{ raw: "H.R. 2", snippet: "In 2023 the House passed H.R. 2." }, { raw: "S. 5", snippet: "Section S. 5." }],
      dateline: "May 11, 2023",
      headline: "House passes border bill",
    });
    expect(checks).toEqual([{ isBill: true, jurisdiction: "US" }, { isBill: false, jurisdiction: "unclear" }]);
    expect(sent).toHaveLength(1);
    expect(sent[0]!.task).toBe("Check bill numbers in context");
    expect(sent[0]!.prompt).toBe(
      `${C.promptCheckCandidate}\n\nHEADLINE: House passes border bill\nDATELINE: May 11, 2023\n\n` +
        "REFERENCE 1: H.R. 2\nSENTENCES 1:\nIn 2023 the House passed H.R. 2.\n\nREFERENCE 2: S. 5\nSENTENCES 2:\nSection S. 5.\n\n" +
        "Answer with a list of kinds, one per REFERENCE, in order.",
    );
    expect(JSON.stringify(sent[0]!.schema)).toContain('"minItems":2,"maxItems":2');
  });

  it("checkCandidates with no headline or dateline", async () => {
    queue("not json");
    expect(await reader.checkCandidates({ items: [{ raw: "AB 1", snippet: "a" }] })).toEqual([{ isBill: false, jurisdiction: "unclear" }]);
    expect(sent[0]!.prompt).toBe(`${C.promptCheckCandidate}\n\nDATELINE: none\n\nREFERENCE 1: AB 1\nSENTENCES 1:\na\n\nAnswer with a list of kinds, one per REFERENCE, in order.`);
  });

  it("checkTitleFits asks one bill per question, rotated, a third time only on a split", async () => {
    queue({ fit: "fits" }, { fit: "unsure" }, { fit: "fits" }, { fit: "does not fit" }, { fit: "does not fit" });
    const summary = "Funds a wall. ".repeat(80);
    expect(
      await reader.checkTitleFits([
        { snippet: "border bill", officialTitle: "Secure the Border Act", officialSummary: summary },
        { snippet: "tips", officialTitle: "Lower Energy Costs Act", officialSummary: null },
      ]),
    ).toEqual([
      { fit: "fits", votes: { agree: 2, asked: 3 } },
      { fit: "does not fit", votes: { agree: 2, asked: 2 } },
    ]);
    const first = `${C.promptTitleFit}\n\nSENTENCES:\nborder bill\n\nOFFICIAL TITLE: Secure the Border Act\nOFFICIAL SUMMARY (start): ${summary.slice(0, 600)}`;
    const second = `${C.promptTitleFit}\n\nSENTENCES:\ntips\n\nOFFICIAL TITLE: Lower Energy Costs Act`;
    expect(sent.map((s) => s.prompt)).toEqual([
      `${first}\n\nAnswer with one of: fits / does not fit / unsure`,
      `${first}\n\nAnswer with one of: does not fit / unsure / fits`,
      `${first}\n\nAnswer with one of: unsure / fits / does not fit`,
      `${second}\n\nAnswer with one of: fits / does not fit / unsure`,
      `${second}\n\nAnswer with one of: does not fit / unsure / fits`,
    ]);
    expect(sent.map((s) => s.task)).toEqual([1, 2, 3, 1, 2].map((n) => `Check the official title fits (ask ${n} of up to 3, answers rotated)`));
    expect(JSON.stringify(sent[1]!.schema)).toContain('"fit"');
  });

  it("findIssues sends today's prompt once", async () => {
    queue({ topics: ["ai", "banks"], jurisdiction: "US", lawmakers: ["A B"] });
    const text = "Story. ".repeat(2000);
    expect(await reader.findIssues({ headline: "H".repeat(300), text })).toEqual({ topics: ["ai", "banks"], billTerms: [], jurisdiction: "US", lawmakers: [{ name: "A B" }], policyAreas: [] });
    expect(sent).toHaveLength(1);
    expect(sent[0]!.task).toBe("Find the story's topics");
    expect(sent[0]!.prompt).toBe(`${C.promptFindIssues}\n\nHEADLINE: ${"H".repeat(200)}\nSTORY:\n${text.slice(0, 6000)}`);
  });

  it("findIssues returns the story's topics and the bill-title terms", async () => {
    const answer = { topics: ["ACA premiums", "health insurance costs"], billTerms: ["premium tax credit", "health insurance marketplace"], jurisdiction: "US", lawmakers: [] };
    queue(answer);
    expect(await reader.findIssues({ headline: "h", text: "t" })).toEqual({ ...answer, policyAreas: [] });
    expect(JSON.stringify(sent[0]!.schema)).toContain('"billTerms"');
    expect(sent[0]!.prompt).toContain("billTerms:");
  });

  it("policyAreas: only names from the official list, no repeats, at most two; missing gives none", async () => {
    const base = { topics: ["ai"], jurisdiction: "US", lawmakers: [] };
    queue(
      { ...base, policyAreas: ["Animals", "Made Up Area", "Animals", 7, "Commerce", "Taxation"] },
      { ...base, policyAreas: "Commerce" },
      base,
    );
    expect((await reader.findIssues({ headline: "h", text: "t" })).policyAreas).toEqual(["Animals", "Commerce"]);
    expect((await reader.findIssues({ headline: "h", text: "t" })).policyAreas).toEqual([]);
    expect((await reader.findIssues({ headline: "h", text: "t" })).policyAreas).toEqual([]);
  });

  it("the findIssues schema carries the policy-area enum, and the prompt asks for it and lists all 32 names", async () => {
    queue({ topics: ["ai"], jurisdiction: "US", lawmakers: [] });
    await reader.findIssues({ headline: "h", text: "t" });
    const schema = JSON.stringify(sent[0]!.schema);
    expect(schema).toContain('"policyAreas"');
    for (const a of POLICY_AREAS) {
      expect(schema).toContain(JSON.stringify(a));
      expect(sent[0]!.prompt).toContain(a);
    }
    expect(POLICY_AREAS).toHaveLength(32);
    expect(sent[0]!.prompt).toContain(" policyAreas: up to 2 of the listed policy areas that the story is about; none if no listed area fits.");
    expect(C.promptFindIssues.startsWith("Read this news story. topics: 2 to 3 short search phrases")).toBe(true);
  });

  it("missing or malformed billTerms become an empty list", async () => {
    queue({ topics: ["ai"], jurisdiction: "US", lawmakers: [] }, { topics: ["ai"], billTerms: "tax credit", jurisdiction: "US", lawmakers: [] }, { topics: ["ai"], billTerms: [7, "::"], jurisdiction: "US", lawmakers: [] });
    for (let i = 0; i < 3; i++) expect(await reader.findIssues({ headline: "h", text: "t" })).toMatchObject({ topics: ["ai"], billTerms: [] });
  });

  it("only text counts as a phrase: null, numbers and objects from the model are dropped, not turned into words", async () => {
    queue({ topics: [null, 2026, { a: 1 }, ["x"], true, "rent increases"], billTerms: [null, 42, "landlord and tenant"], jurisdiction: "US", lawmakers: [] });
    const r = await reader.findIssues({ headline: "h", text: "t" });
    expect(r.topics).toEqual(["rent increases"]);
    expect(r.billTerms).toEqual(["landlord and tenant"]);
  });

  it("a hyphen inside a word stays a hyphen; every other dash is a space, so no '-word' reaches a search query", async () => {
    queue({
      topics: ["Ocasio\u2011Cortez resolution", "rent \u2014 costs", "rent\u2014costs", "tax\u2212credit", "rent- costs", "rent -costs"],
      billTerms: ["energy\u2010storage", "tax-credit", "e-mail rules"], jurisdiction: "US", lawmakers: [],
    });
    const r = await reader.findIssues({ headline: "h", text: "t" });
    // U+2010 and U+2011 are hyphens; the em dash and the minus sign are punctuation; duplicates collapse ("rent costs").
    expect(r.topics).toEqual(["Ocasio-Cortez resolution", "rent costs", "tax credit"]);
    expect(r.billTerms).toEqual(["energy-storage", "tax-credit", "e-mail rules"]);
    for (const phrase of [...r.topics, ...r.billTerms]) expect(phrase).not.toMatch(/(^|\s)-|-(\s|$)/);
  });


  it("keeps up to ten named lawmakers", async () => {
    const names = Array.from({ length: 12 }, (_, i) => `Pat Name${i}`);
    queue({ topics: ["ai"], jurisdiction: "US", lawmakers: names });
    expect((await reader.findIssues({ headline: "h", text: "t" })).lawmakers).toEqual(names.slice(0, 10).map((name) => ({ name })));
  });

  it("more than three of either are cut to three", async () => {
    queue({ topics: ["aa", "bb", "cc", "dd"], billTerms: ["ee", "ff", "gg", "hh"], jurisdiction: "US", lawmakers: [] });
    const r = await reader.findIssues({ headline: "h", text: "t" });
    expect(r.topics).toEqual(["aa", "bb", "cc"]);
    expect(r.billTerms).toEqual(["ee", "ff", "gg"]);
  });

  it("judgeRelatedMany sends today's prompts; the third ask covers only unsettled bills", async () => {
    queue({ bill1: "same policy", bill2: "different", bill3: "same policy" }, { bill1: "same policy", bill2: "same policy", bill3: "different" }, { bill1: "different", bill2: "different" });
    const text = "t".repeat(3000);
    expect(await reader.judgeRelatedMany({ headline: "h", text, titles: ["One Act", "Two Act", "Three Act"] })).toEqual([
      { judgment: "same policy", votes: { agree: 2, asked: 2 } },
      { judgment: "different", votes: { agree: 2, asked: 3 } },
      { judgment: "different", votes: { agree: 2, asked: 3 } },
    ]);
    const story = `HEADLINE: h\nSTORY: ${text.slice(0, 2500)}`;
    const p = (list: string, order: string) => `${C.promptJudgeRelated}\n\n${story}\n\n${list}\n\nFor each BILL, answer with one of: ${order}`;
    expect(sent.map((s) => s.prompt)).toEqual([
      p("BILL 1: One Act\nBILL 2: Two Act\nBILL 3: Three Act", "same policy / same broad area only / different"),
      p("BILL 1: One Act\nBILL 2: Two Act\nBILL 3: Three Act", "same broad area only / different / same policy"),
      p("BILL 1: Two Act\nBILL 2: Three Act", "different / same policy / same broad area only"),
    ]);
    expect(sent.map((s) => s.task)).toEqual([1, 2, 3].map((n) => `Judge related bills (ask ${n} of up to 3, answers rotated)`));
    expect(Object.keys((sent[2]!.schema as { properties: object }).properties)).toEqual(["bill1", "bill2"]);
  });

  it("sends nothing for empty lists", async () => {
    expect(await reader.checkCandidates({ items: [] })).toEqual([]);
    expect(await reader.checkTitleFits([])).toEqual([]);
    expect(await reader.judgeRelatedMany({ headline: "h", text: "t", titles: [] })).toEqual([]);
    expect(sent).toEqual([]);
  });
});

describe("reader engine, fitsPerAsk 'all' (one question per round for every open bill)", () => {
  const reader = makeReader(ask, { fitsPerAsk: "all" });
  const items = [
    { snippet: "border bill", officialTitle: "Secure the Border Act", officialSummary: "Funds a wall." },
    { snippet: "tips", officialTitle: "Lower Energy Costs Act" },
    { snippet: "reserve", officialTitle: "Petroleum Reserve Act" },
  ];

  it("asks once per round with every open bill and settles each bill on its own", async () => {
    queue({ bill1: "fits", bill2: "does not fit", bill3: "fits" }, { bill1: "fits", bill2: "does not fit", bill3: "unsure" }, { bill1: "does not fit" });
    expect(await reader.checkTitleFits(items)).toEqual([
      { fit: "fits", votes: { agree: 2, asked: 2 } },
      { fit: "does not fit", votes: { agree: 2, asked: 2 } },
      { fit: "unsure", votes: { agree: 1, asked: 3 } }, // no majority
    ]);
    expect(sent).toHaveLength(3);
    const intro =
      "A news article mentions bill numbers. For each BILL, decide whether its OFFICIAL TITLE (and OFFICIAL SUMMARY, when given) " +
      "is the bill that BILL's SENTENCES describe. Judge each BILL on its own. " +
      "Answer 'fits' if the official record's subject matches what the sentences say the bill does or is about. " +
      "Answer 'does not fit' if the official record is about a different subject. " +
      "Answer 'unsure' only if the sentences say nothing about the bill's subject.";
    const allThree =
      "BILL 1\nSENTENCES 1:\nborder bill\nOFFICIAL TITLE 1: Secure the Border Act\nOFFICIAL SUMMARY 1 (start): Funds a wall.\n\n" +
      "BILL 2\nSENTENCES 2:\ntips\nOFFICIAL TITLE 2: Lower Energy Costs Act\n\n" +
      "BILL 3\nSENTENCES 3:\nreserve\nOFFICIAL TITLE 3: Petroleum Reserve Act\n\n" +
      "Answer once per BILL: bill1 is for BILL 1, bill2 is for BILL 2, bill3 is for BILL 3.\n";
    expect(sent.map((s) => s.prompt)).toEqual([
      `${intro}\n\n${allThree}For each BILL, answer with one of: fits / does not fit / unsure`,
      `${intro}\n\n${allThree}For each BILL, answer with one of: does not fit / unsure / fits`,
      // Round three: only the unsettled third bill, renumbered as BILL 1.
      `${intro}\n\nBILL 1\nSENTENCES 1:\nreserve\nOFFICIAL TITLE 1: Petroleum Reserve Act\n\n` +
        "Answer once per BILL: bill1 is for BILL 1.\nFor each BILL, answer with one of: unsure / fits / does not fit",
    ]);
    expect(Object.keys((sent[0]!.schema as { properties: object }).properties)).toEqual(["bill1", "bill2", "bill3"]);
    expect(Object.keys((sent[2]!.schema as { properties: object }).properties)).toEqual(["bill1"]);
    expect(sent.map((s) => s.task)).toEqual([1, 2, 3].map((n) => `Check the official titles fit (ask ${n} of up to 3, answers rotated)`));
  });

  it("skips the third round when every bill is settled, and a malformed answer counts for nothing", async () => {
    queue({ bill1: "fits", bill2: "fits", bill3: "fits" }, { bill1: "fits", bill2: "fits", bill3: "fits" });
    expect((await reader.checkTitleFits(items)).map((r) => r.fit)).toEqual(["fits", "fits", "fits"]);
    expect(sent).toHaveLength(2);
    sent = [];
    queue("not json", "not json", "not json");
    expect((await reader.checkTitleFits(items)).map((r) => r.fit)).toEqual(["unsure", "unsure", "unsure"]);
    expect(sent).toHaveLength(3);
  });
});

it("reader.ts reaches no model: no getGenerativeModel, InferenceMode or runOnDevice", () => {
  const source = readFileSync(join(import.meta.dirname, "../src/reader.ts"), "utf8");
  expect(source).not.toMatch(/getGenerativeModel|InferenceMode|runOnDevice/);
});
