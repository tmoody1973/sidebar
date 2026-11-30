import { describe, expect, it, vi } from "vitest";
import { fromCongressGov, type BillRecord } from "@sidebar/core";
import { runPipeline, type PipelineDeps } from "../src/panel/pipeline";
import { fixture } from "../../../packages/core/test/load";
import { batched, type OneCandidate, type OneFit } from "./pipelineFakes";

const NOW = new Date("2026-11-28T12:00:00Z");
const pad = (s: string) => `${s} ${"The story continues with more reporting on the debate in Washington. ".repeat(4)}`;

const placeholderHr2 = fromCongressGov(fixture("congress-hr2-119.json"), { actions: [] }, { summaries: [] }, { pagination: { count: 0 } }, NOW);
const record = (over: Partial<BillRecord>): BillRecord => ({
  ...placeholderHr2,
  billId: "us-118-hr-2", congressOrSession: 118, title: "Secure the Border Act of 2023",
  actions: [{ date: "2023-05-11", text: "Passed/agreed to in House", code: "8000", classification: [], chamber: null }],
  latestAction: { date: "2023-05-11", text: "Passed/agreed to in House" }, sessionEnded: true, ...over,
});

type OneByOne = { checkCandidate: OneCandidate; checkTitleFit: OneFit };

function deps(over: Partial<PipelineDeps & OneByOne> = {}): PipelineDeps & OneByOne {
  const one: OneByOne = {
    checkCandidate: over.checkCandidate ?? vi.fn(async () => ({ isBill: true, jurisdiction: "US" as const })),
    checkTitleFit: over.checkTitleFit ?? vi.fn(async () => ({ fit: "fits" as const, votes: { agree: 2, asked: 2 } })),
  };
  return {
    ...one,
    ...batched(one),
    lookupBill: vi.fn(async (id: string) => {
      if (id === "us-119-hr-2") return placeholderHr2;
      if (id === "us-118-hr-2") return record({});
      throw Object.assign(new Error("not found"), { code: "functions/not-found" });
    }),
    online: true,
    now: NOW,
    ...over,
  };
}

const spikeArticle = { title: "House GOP border bill", text: pad("Republicans pushed H.R. 2 through the House on a party-line vote. The bill would restart wall construction."), published: "2023-05-12T10:00:00Z" };

describe("runPipeline", () => {
  it("never shows the 119th Congress H.R. 2 placeholder; retries the previous Congress", async () => {
    const d = deps({ checkCandidate: vi.fn(async () => ({ isBill: true, jurisdiction: "US" as const })) });
    const result = await runPipeline({ ...spikeArticle, published: undefined }, d);
    expect(result.state).toBe("results");
    if (result.state !== "results") return;
    const ids = result.cards.map((c) => (c.kind === "card" ? c.record.billId : c.billId));
    expect(ids).not.toContain("us-119-hr-2");
    expect(ids).toEqual(["us-118-hr-2"]);
  });

  it('a card carries the number as the story wrote it ("mention"), for highlighting', async () => {
    const result = await runPipeline(spikeArticle, deps());
    if (result.state !== "results" || result.cards[0]?.kind !== "card") throw new Error("expected a card");
    expect(result.cards[0].mention).toBe("H.R. 2");
  });

  it("passes the matched snippet and the article language to the card", async () => {
    const result = await runPipeline({ ...spikeArticle, lang: "es" }, deps());
    if (result.state !== "results" || result.cards[0]?.kind !== "card") throw new Error("expected a card");
    expect(result.cards[0].quote).toContain("Republicans pushed H.R. 2 through the House");
    expect(result.cards[0].language).toBe("es");
  });

  it("keeps the bill mention in the quote when the sentence before it is long", async () => {
    const long = `${"Members spent the whole week arguing about the calendar, the recess schedule and a dozen unrelated procedural motions ".repeat(3)}.`;
    const page = { ...spikeArticle, text: pad(`${long} Republicans pushed H.R. 2 through the House on a party-line vote. The bill would restart wall construction.`) };
    const result = await runPipeline(page, deps());
    if (result.state !== "results" || result.cards[0]?.kind !== "card") throw new Error("expected a card");
    expect(result.cards[0].quote).toContain("H.R. 2");
    expect(result.cards[0].quote!.length).toBeLessThanOrEqual(282);
  });

  it("uses the publish date for the default Congress", async () => {
    const d = deps();
    await runPipeline(spikeArticle, d);
    expect(d.lookupBill).toHaveBeenCalledWith("us-118-hr-2");
    expect(d.lookupBill).not.toHaveBeenCalledWith("us-119-hr-2");
  });

  it("drops a candidate the model places in another state, without a lookup", async () => {
    const d = deps({ checkCandidate: vi.fn(async () => ({ isBill: true, jurisdiction: "other state" as const })) });
    const result = await runPipeline({ title: "CA", text: pad("California lawmakers revisited AB 5, the gig worker law, on Monday.") }, d);
    expect(result).toMatchObject({ state: "results", cards: [], dropped: 1 });
    expect(d.lookupBill).not.toHaveBeenCalled();
  });

  it("drops a candidate whose jurisdiction disagrees with its pattern", async () => {
    const d = deps({ checkCandidate: vi.fn(async () => ({ isBill: true, jurisdiction: "Wisconsin" as const })) });
    const result = await runPipeline(spikeArticle, d);
    expect(result).toMatchObject({ state: "results", cards: [], dropped: 1 });
  });

  it("drops a candidate when the title check is unsure", async () => {
    const d = deps({ checkTitleFit: vi.fn(async () => ({ fit: "unsure" as const, votes: { agree: 1, asked: 3 } })) });
    const result = await runPipeline(spikeArticle, d);
    expect(result).toMatchObject({ state: "results", cards: [], dropped: 1 });
  });

  it("drops on a named act that shares no words with the official title, before asking the model", async () => {
    const d = deps({ lookupBill: vi.fn(async () => record({ title: "An act to provide for reconciliation" })) });
    const result = await runPipeline({ ...spikeArticle, text: pad("The Insulin Price Cap Act, H.R. 2, passed the House in 2023.") }, d);
    expect(result).toMatchObject({ state: "results", cards: [], dropped: 1 });
    expect(d.checkTitleFit).not.toHaveBeenCalled();
  });

  it("reports an article with no bill numbers as empty", async () => {
    const d = deps();
    expect(await runPipeline({ title: "Bills win", text: pad("The Buffalo Bills won on Sunday.") }, d)).toEqual({ state: "empty" });
    expect(d.checkCandidate).not.toHaveBeenCalled();
  });

  it("reports a page with almost no text as unreadable", async () => {
    expect(await runPipeline({ title: "Video", text: "Watch: H.R. 2 explained" }, deps())).toEqual({ state: "unreadable" });
  });

  it("turns a lookup outage into an error card, not a dropped bill", async () => {
    const d = deps({ lookupBill: vi.fn(async () => Promise.reject(Object.assign(new Error("down"), { code: "functions/unavailable" }))) });
    const result = await runPipeline(spikeArticle, d);
    expect(result).toMatchObject({ state: "results", cards: [{ kind: "lookup-error", billId: "us-118-hr-2", label: "H.R. 2" }] });
  });

  it("offline shows on-device results and queues nothing", async () => {
    const d = deps({ online: false });
    expect(await runPipeline(spikeArticle, d)).toEqual({ state: "offline", found: ["H.R. 2"] });
    expect(d.lookupBill).not.toHaveBeenCalled();
  });

  it("uses a Wisconsin session the sentences state, read by code", async () => {
    const d = deps({ checkCandidate: vi.fn(async () => ({ isBill: true, jurisdiction: "Wisconsin" as const })) });
    await runPipeline({ title: "x", text: pad("In the 2023 legislative session, Assembly Bill 50 failed in the Senate."), published: "2026-01-01" }, d);
    expect(vi.mocked(d.lookupBill).mock.calls[0]?.[0]).toBe("wi-2023-ab-50");
  });
});

describe("runPipeline: review fixes", () => {
  it("falls back to the story date when the sentences state no Congress", async () => {
    const d = deps();
    await runPipeline({ title: "x", text: pad("Republicans pushed H.R. 2 through the House."), published: "2026-01-01" }, d);
    expect(vi.mocked(d.lookupBill).mock.calls[0]?.[0]).toBe("us-119-hr-2");
  });

  it("uses a Congress written in the sentences, without the date fallback, and does not call it a date match", async () => {
    const d = deps();
    const text = pad("In the 118th Congress, Republicans pushed H.R. 2, a border bill, through the House.");
    const result = await runPipeline({ title: "House GOP border bill", text, published: "2026-01-01" }, d);
    expect(vi.mocked(d.lookupBill).mock.calls.map((c) => c[0])).toEqual(["us-118-hr-2"]);
    expect(result.state === "results" && result.cards[0]).toMatchObject({ kind: "card", assumed: false });
  });

  // Review finding 2026-11-29: a Congress stated in a neighbouring sentence can belong to a different bill.
  const neighbour = pad("Rep. Smith introduced H.R. 2 on Tuesday to secure the border. A similar measure passed the House in the 118th Congress but died in the Senate.");

  it("falls back to the story-date session when the stated one does not fit, and says it matched by date", async () => {
    const lookupBill = vi.fn(async (id: string) => record(id === "us-118-hr-2" ? { billId: id, title: "Unrelated Ferry Act" } : { billId: id, congressOrSession: 119, title: "Secure the Border Act of 2025" }));
    const checkTitleFit = vi.fn(async (i: { officialTitle: string }) => ({ fit: i.officialTitle.includes("Border") ? ("fits" as const) : ("does not fit" as const), votes: { agree: 2, asked: 2 } }));
    const result = await runPipeline({ title: "Border bill returns", text: neighbour, published: "2026-01-01" }, deps({ lookupBill, checkTitleFit }));
    expect(lookupBill.mock.calls.map((c) => c[0])).toEqual(["us-118-hr-2", "us-119-hr-2"]);
    expect(result.state === "results" && result.cards).toMatchObject([{ kind: "card", record: { billId: "us-119-hr-2" }, assumed: true }]);
  });

  it("holds a stated session that differs from the story's date to the shared-topic gate, like any other guess", async () => {
    // The model says "fits" with no evidence (B3); the wrong-Congress record shares no topic word with the story.
    const lookupBill = vi.fn(async (id: string) => {
      if (id === "us-118-hr-2") return record({ billId: id, title: "Unrelated Ferry Act" });
      throw Object.assign(new Error("not found"), { code: "functions/not-found" });
    });
    const result = await runPipeline({ title: "Border bill returns", text: neighbour, published: "2026-01-01" }, deps({ lookupBill }));
    expect(result).toMatchObject({ state: "results", cards: [], dropped: 1 });
  });

  it("does not drop a bill when the sentence only says 'the Act'", async () => {
    const d = deps();
    const result = await runPipeline({ ...spikeArticle, text: pad("The Act, known as H.R. 2, passed the House in 2023 after a long fight.") }, d);
    expect(result).toMatchObject({ state: "results", cards: [{ kind: "card" }] });
  });
});

describe("runPipeline: title check context", () => {
  it("passes the start of the official summary to the title check", async () => {
    const d = deps({ lookupBill: vi.fn(async () => record({ summaryText: "Secures the border. ".repeat(100) })) });
    await runPipeline(spikeArticle, d);
    const input = vi.mocked(d.checkTitleFit).mock.calls[0]![0] as { officialSummary?: string };
    expect(input.officialSummary?.startsWith("Secures the border.")).toBe(true);
    expect(input.officialSummary!.length).toBeLessThanOrEqual(600);
  });
});

describe("runPipeline: popular names", () => {
  it("accepts a bill the article calls by its popular name", async () => {
    const d = deps({ lookupBill: vi.fn(async () => record({ title: "An act to provide for reconciliation pursuant to title II of H. Con. Res. 14.", otherTitles: ["One Big Beautiful Bill Act"], shortTitle: "One Big Beautiful Bill Act" })) });
    const result = await runPipeline({ ...spikeArticle, text: pad("The One Big Beautiful Bill Act, also known as H.R. 2, cut Medicaid.") }, d);
    expect(result).toMatchObject({ state: "results", cards: [{ kind: "card" }] });
    const input = vi.mocked(d.checkTitleFit).mock.calls[0]![0] as { officialTitle: string };
    expect(input.officialTitle).toContain("One Big Beautiful Bill Act");
  });
});

describe("runPipeline: headline", () => {
  it("passes the page title to the candidate check", async () => {
    const d = deps();
    await runPipeline({ ...spikeArticle, title: "Senate passes border bill" }, d);
    expect(vi.mocked(d.checkCandidate).mock.calls[0]![0]).toMatchObject({ headline: "Senate passes border bill" });
  });
});

describe("runPipeline: older-session fallback needs a shared topic word", () => {
  // B3 (Wisconsin Examiner, 2026-02-20): 2025 AB 1027 is about FoodShare data; 2023 AB 1027 is a truancy grant.
  const b3 = {
    title: "Assembly passes bill to ban soda and candy from SNAP and fund positions to keep error rate low",
    text: pad("The bill would require Wisconsin to compile and turn over data to the federal government on all Wisconsin FoodShare recipients since 2020. The Assembly passed the bill, AB 1027, in a 54-39 vote with Rep. Jodi Emerson (D-Eau Claire) joining Republicans in favor. On behalf of Wisconsin, Attorney General Josh Kaul joined a lawsuit with 21 other states to block the order."),
    published: "2026-02-20T10:00:00Z",
  };
  const truancy = record({
    billId: "wi-2023-ab-1027", jurisdiction: "wi", congressOrSession: 2023, displayNumber: "AB 1027",
    title: "Relating to: funding a truancy reduction grant program and making an appropriation. (FE)", otherTitles: [],
    summaryText: "This bill gives $2 million to the Department of Public Instruction to help school districts reduce student absences.",
  });

  it("rejects a previous-session bill the model calls a fit when no topic word is shared", async () => {
    const d = deps({
      checkCandidate: vi.fn(async () => ({ isBill: true, jurisdiction: "Wisconsin" as const })),
      checkTitleFit: vi.fn(async (input: { officialTitle: string }) => ({ fit: input.officialTitle.includes("truancy") ? ("fits" as const) : ("does not fit" as const), votes: { agree: 2, asked: 2 } })),
      lookupBill: vi.fn(async (id: string) => (id === "wi-2023-ab-1027" ? truancy : record({ billId: id, title: "Relating to: sharing FoodShare data with the federal government.", otherTitles: [] }))),
    });
    const result = await runPipeline(b3, d);
    expect(result).toMatchObject({ state: "results", cards: [] });
  });
});

describe("runPipeline: agreement", () => {
  it("carries the title check's votes onto the card", async () => {
    const d = deps({ checkTitleFit: vi.fn(async () => ({ fit: "fits" as const, votes: { agree: 2, asked: 3 } })) });
    const result = await runPipeline(spikeArticle, d);
    expect(result).toMatchObject({ state: "results", cards: [{ kind: "card", votes: { agree: 2, asked: 3 } }] });
  });
});


describe("runPipeline: all of a story's bills in one call per step", () => {
  const story = pad("The House passed H.R. 2, the border bill, and the Senate took up S. 5, a water bill, and H.R. 7 on roads.");
  const rec = (billId: string, title: string, congress: number) => record({ billId, title, congressOrSession: congress });
  const spy = (d: PipelineDeps) => ({ ...d, checkCandidates: vi.fn(d.checkCandidates), checkTitleFits: vi.fn(d.checkTitleFits) });

  it("checks every number in one call and every fit in one call, cards in story order", async () => {
    const d = spy(deps({ lookupBill: vi.fn(async (id: string) => (id === "us-119-hr-2" ? rec(id, "Border Act", 119) : id === "us-119-s-5" ? rec(id, "Water Act", 119) : rec(id, "Roads Act", 119))) }));
    const result = await runPipeline({ title: "Congress acts", text: story, published: "2026-03-02T09:00:00Z" }, d);
    expect(d.checkCandidates).toHaveBeenCalledTimes(1);
    expect(d.checkCandidates.mock.calls[0]![0].items.map((i) => i.raw)).toEqual(["H.R. 2", "S. 5", "H.R. 7"]);
    expect(d.checkTitleFits).toHaveBeenCalledTimes(1);
    expect(d.checkTitleFits.mock.calls[0]![0]).toHaveLength(3);
    expect(result.state === "results" && result.cards.map((c) => (c.kind === "card" ? c.record.billId : c.billId))).toEqual(["us-119-hr-2", "us-119-s-5", "us-119-hr-7"]);
  });

  it("retries only the bills that did not fit, in one more call, with the strict shared-topic gate", async () => {
    const lookupBill = vi.fn(async (id: string) =>
      id === "us-119-hr-2" ? rec(id, "Border Act", 119) : id === "us-119-s-5" ? rec(id, "Lunar Mining Act", 119) : id === "us-118-s-5" ? rec(id, "Clean Water Act", 118) : id === "us-119-hr-7" ? rec(id, "Tax Act", 119) : rec(id, "Unrelated Ferry Act", 118),
    );
    const checkTitleFit = vi.fn(async (i: { officialTitle: string }) => ({ fit: /Border|Water|Ferry/.test(i.officialTitle) ? ("fits" as const) : ("does not fit" as const), votes: { agree: 2, asked: 2 } }));
    const d = spy(deps({ lookupBill, checkTitleFit }));
    const result = await runPipeline({ title: "Congress acts", text: story, published: "2026-03-02T09:00:00Z" }, d);
    expect(d.checkTitleFits).toHaveBeenCalledTimes(2);
    expect(d.checkTitleFits.mock.calls[1]![0].map((i) => i.officialTitle)).toEqual(["Clean Water Act", "Unrelated Ferry Act"]);
    // S. 5 is retried and shares "water" with the story; H.R. 7's older record "fits" but shares no topic word: dropped.
    expect(result.state === "results" && result.cards.map((c) => (c.kind === "card" ? c.record.billId : c.billId))).toEqual(["us-119-hr-2", "us-118-s-5"]);
    expect(result.state === "results" && result.dropped).toBe(1);
  });

  it("keeps a lookup error in its place among the cards, and votes only on bills that resolved", async () => {
    const lookupBill = vi.fn(async (id: string) => {
      if (id === "us-119-s-5") throw new Error("unavailable");
      return rec(id, id === "us-119-hr-2" ? "Border Act" : "Roads Act", 119);
    });
    const d = spy(deps({ lookupBill }));
    const result = await runPipeline({ title: "Congress acts", text: story, published: "2026-03-02T09:00:00Z" }, d);
    expect(result.state === "results" && result.cards.map((c) => c.kind)).toEqual(["card", "lookup-error", "card"]);
    expect(d.checkTitleFits.mock.calls[0]![0].map((i) => i.officialTitle)).toEqual(["Border Act", "Roads Act"]);
  });
});
