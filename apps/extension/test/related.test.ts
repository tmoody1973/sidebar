import { describe, expect, it, vi } from "vitest";
import type { Issues, RelatedJudgment } from "@sidebar/ai";
import type { Member, Votes } from "@sidebar/core";
import { findRelated, type RelatedDeps, type Place, type Stage } from "../src/panel/related";

const MEMBERS: Member[] = [{ id: "F000454", first: "Bill", last: "Foster", nickname: null, full: "Bill Foster", chamber: "House", state: "IL" }];
const page = { title: "Foster bill would bolster tech use to monitor AI financial risks", text: "Story. ".repeat(100) };
const issues = (over: Partial<Issues> = {}): Issues => ({
  topics: ["AI risk monitoring", "financial stress testing"], billTerms: [], jurisdiction: "US", lawmakers: [{ name: "Rep. Bill Foster" }], policyAreas: [], ...over,
});
const FOUND = [
  { billId: "us-119-hr-9902", title: "Federal Naming Standards Act", sponsorId: "F000454", matched: [] },
  { billId: "us-119-hr-10230", title: "Strengthening Oversight for the Financial Sector Act of 2026", sponsorId: "F000454", matched: ["financial stress testing"] },
  { billId: "us-119-s-5358", title: "Financial Artificial Intelligence Risk Reduction Act", sponsorId: null, matched: ["AI risk monitoring"] },
  { billId: "us-119-hr-9268", title: "Stop Crypto ATM Scams Act", sponsorId: null, matched: [] },
];
const JUDGE: Record<string, RelatedJudgment> = {
  "Strengthening Oversight for the Financial Sector Act of 2026": "same broad area only",
  "Financial Artificial Intelligence Risk Reduction Act": "same policy",
  "Federal Naming Standards Act": "different",
  "Stop Crypto ATM Scams Act": "different",
};

// Fakes the one-question-for-all-bills judge from a per-title answer.
const judgeEach = (f: (title: string) => { judgment: RelatedJudgment; votes: Votes }) => vi.fn(async ({ titles }: { titles: string[] }) => titles.map(f));

function deps(over: Partial<RelatedDeps> = {}): RelatedDeps {
  return {
    members: MEMBERS,
    findIssues: vi.fn(async () => issues()),
    searchRelated: vi.fn(async () => FOUND),
    judgeRelatedMany: judgeEach((title) => ({ judgment: JUDGE[title] ?? "different", votes: { agree: 2, asked: 2 } })),
    ...over,
  };
}

const KW = ["AI risk monitoring", "financial stress testing"];
const both: Place[] = ["wi", "us"];
const bill = (n: number, title: string, over: Record<string, unknown> = {}) => ({ billId: `us-119-hr-${n}`, title, sponsorId: null, matched: [] as string[], ...over });
const same = judgeEach(() => ({ judgment: "same policy", votes: { agree: 2, asked: 2 } }));

describe("findRelated", () => {
  it("searches every chosen place with the same phrases, topics first then bill terms, at most five; member IDs only on us", async () => {
    const d = deps({ findIssues: vi.fn(async () => issues({ topics: ["rent increases", "tenant notice"], billTerms: ["landlord and tenant", "Rent Increases", "rental agreements", "eviction"] })) });
    await findRelated(page, d, both);
    const keywords = ["rent increases", "tenant notice", "landlord and tenant", "rental agreements", "eviction"];
    expect(d.searchRelated).toHaveBeenCalledTimes(2);
    expect(d.searchRelated).toHaveBeenNthCalledWith(1, { jurisdiction: "wi", keywords, memberIds: [], withSource: true });
    expect(d.searchRelated).toHaveBeenNthCalledWith(2, { jurisdiction: "us", keywords, memberIds: ["F000454"], withSource: true });
  });

  it("one place chosen searches only that place", async () => {
    const d = deps();
    await findRelated(page, d, ["us"]);
    expect(d.searchRelated).toHaveBeenCalledTimes(1);
    expect(d.searchRelated).toHaveBeenCalledWith({ jurisdiction: "us", keywords: KW, memberIds: ["F000454"], withSource: true });
  });

  it("a bill whose title shares no word with the story is still judged, with a reason from the search phrase", async () => {
    const d = deps({ findIssues: vi.fn(async () => issues({ topics: ["data centers"], lawmakers: [] })), searchRelated: vi.fn(async () => [bill(1, "Large energy customer fees", { matched: ["data centers"] })]), judgeRelatedMany: same });
    const r = await findRelated({ title: "Data centers strain the grid", text: "Story." }, d, ["us"]);
    expect(vi.mocked(d.judgeRelatedMany).mock.calls[0]![0].titles).toEqual(["Large energy customer fees"]);
    expect(r).toMatchObject({ state: "related", picks: [{ title: "Large energy customer fees", reason: "Sidebar's search of the official records for \u201Cdata centers\u201D returned this bill." }] });
  });

  it("keeps the existing fact-based reasons", async () => {
    const r = await findRelated(page, deps({ searchRelated: vi.fn(async () => FOUND) }), ["us"]);
    expect(r).toEqual({ state: "related", judged: 4, keywords: KW, searched: ["us"], failed: [], picks: [
      { billId: "us-119-s-5358", title: "Financial Artificial Intelligence Risk Reduction Act", match: "same policy", reason: "Title and story both mention: financial, risks.", votes: { agree: 2, asked: 2 } },
      { billId: "us-119-hr-10230", title: "Strengthening Oversight for the Financial Sector Act of 2026", match: "same area", reason: "Sponsored by Rep. Bill Foster, who is named in this story. Title and story both mention: financial.", votes: { agree: 2, asked: 2 }, sponsorName: "Rep. Bill Foster" },
    ] });
  });

  it("a named sponsor's bill with no shared words keeps the sponsor sentence only", async () => {
    const d = deps({ searchRelated: vi.fn(async () => [bill(1, "Federal Naming Standards Act", { sponsorId: "F000454", matched: ["AI risk monitoring"] })]), judgeRelatedMany: same });
    const r = await findRelated(page, d, ["us"]);
    expect(r.state === "related" && r.picks[0]!.reason).toBe("Sponsored by Rep. Bill Foster, who is named in this story.");
  });

  it("judges at most four bills per place when two places are chosen, in one list per place", async () => {
    const many = (p: string) => Array.from({ length: 7 }, (_, i) => bill(i + 1, `${p} Financial Risk Act ${i}`));
    const d = deps({ searchRelated: vi.fn(async ({ jurisdiction }) => many(jurisdiction)) });
    const r = await findRelated(page, d, both);
    const calls = vi.mocked(d.judgeRelatedMany).mock.calls.map((c) => c[0].titles);
    expect(calls).toHaveLength(2);
    expect(calls.map((t) => t.length)).toEqual([4, 4]);
    expect(calls[0]!.every((t) => t.startsWith("wi"))).toBe(true);
    expect(calls[1]!.every((t) => t.startsWith("us"))).toBe(true);
    expect(r).toMatchObject({ judged: 8 });
  });

  it("judges up to eight bills in two lists of four when one place is chosen", async () => {
    const many = Array.from({ length: 15 }, (_, i) => bill(i + 1, `Financial Risk Act ${i}`));
    const d = deps({ searchRelated: vi.fn(async () => many) });
    const r = await findRelated(page, d, ["us"]);
    expect(vi.mocked(d.judgeRelatedMany).mock.calls.map((c) => c[0].titles.length)).toEqual([4, 4]);
    expect(r).toMatchObject({ judged: 8 });
  });

  it("ranks before judging: bills found by more phrases, then shared title words, then a named sponsor", async () => {
    const five = [
      bill(1, "Unrelated Alpha Act"),
      bill(2, "Unrelated Beta Act", { matched: KW }),
      bill(3, "Financial Risk Act"),
      bill(4, "Unrelated Gamma Act", { sponsorId: "F000454" }),
      bill(5, "Unrelated Delta Act", { matched: ["AI risk monitoring"] }),
    ];
    const d = deps({ searchRelated: vi.fn(async () => five), judgeRelatedMany: judgeEach(() => ({ judgment: "different", votes: { agree: 2, asked: 2 } })) });
    await findRelated(page, d, ["us"]);
    // scores: beta 4, financial-risk 2, delta 2 (tie: server order), gamma 1, alpha 0; nothing is filtered out
    expect(vi.mocked(d.judgeRelatedMany).mock.calls.flatMap((c) => c[0].titles)).toEqual([
      "Unrelated Beta Act", "Financial Risk Act", "Unrelated Delta Act", "Unrelated Gamma Act", "Unrelated Alpha Act",
    ]);
  });

  it("with two places, only the top four of each place are judged", async () => {
    const five = [bill(1, "A One"), bill(2, "B Two"), bill(3, "C Three"), bill(4, "D Four"), bill(5, "E Five", { matched: KW })];
    const d = deps({ searchRelated: vi.fn(async () => five) });
    await findRelated(page, d, ["wi", "us"]);
    const first = vi.mocked(d.judgeRelatedMany).mock.calls[0]![0].titles;
    expect(first[0]).toBe("E Five");
    expect(first).not.toContain("D Four");
  });

  it("one place fails, the other answers", async () => {
    const searchRelated = vi.fn(async ({ jurisdiction }: { jurisdiction: "us" | "wi" }) => {
      if (jurisdiction === "wi") throw new Error("down");
      return [bill(1, "Financial Risk Act")];
    });
    const r = await findRelated(page, deps({ searchRelated, judgeRelatedMany: same }), both);
    expect(r).toMatchObject({ state: "related", searched: ["us"], failed: ["wi"] });
    expect(await findRelated(page, deps({ searchRelated, judgeRelatedMany: judgeEach(() => ({ judgment: "different", votes: { agree: 2, asked: 2 } })) }), both)).toEqual({ state: "error", searched: ["us"], failed: ["wi"] });
    expect(await findRelated(page, deps({ searchRelated: vi.fn(async ({ jurisdiction }) => { if (jurisdiction === "wi") throw new Error("down"); return []; }) }), both)).toEqual({ state: "error", searched: ["us"], failed: ["wi"] });
  });

  it("every place fails", async () => {
    expect(await findRelated(page, deps({ searchRelated: vi.fn(async () => Promise.reject(new Error("unavailable"))) }), both)).toEqual({ state: "error", searched: [], failed: ["wi", "us"] });
  });

  it("a story about another state is searched where the reader chose", async () => {
    const d = deps({ findIssues: vi.fn(async () => issues({ jurisdiction: "other state" })) });
    await findRelated(page, d, both);
    expect(d.searchRelated).toHaveBeenCalledTimes(2);
  });

  it("no phrases at all sends nothing", async () => {
    const d = deps({ findIssues: vi.fn(async () => issues({ topics: [], billTerms: [] })) });
    expect(await findRelated(page, d, both)).toEqual({ state: "none", reason: "not-searched", judged: 0, keywords: [], searched: [] });
    expect(d.searchRelated).not.toHaveBeenCalled();
  });

  it("drops phrases that contain a named lawmaker's last name, topics and bill terms alike; only names sends nothing; bill terms alone are searched", async () => {
    const d = deps({ findIssues: vi.fn(async () => issues({ topics: ["Foster AI bill", "financial risk"], billTerms: ["Rep. Foster plan", "stress testing"] })) });
    await findRelated(page, d, ["us"]);
    expect(d.searchRelated).toHaveBeenCalledWith({ jurisdiction: "us", keywords: ["financial risk", "stress testing"], memberIds: ["F000454"], withSource: true });
    const onlyNames = deps({ findIssues: vi.fn(async () => issues({ topics: ["Bill Foster"], billTerms: ["Foster act"] })) });
    expect(await findRelated(page, onlyNames, ["us"])).toEqual({ state: "none", reason: "not-searched", judged: 0, keywords: [], searched: [] });
    expect(onlyNames.searchRelated).not.toHaveBeenCalled();
    const termsOnly = deps({ findIssues: vi.fn(async () => issues({ topics: [], billTerms: ["financial stability"] })) });
    await findRelated(page, termsOnly, ["us"]);
    expect(termsOnly.searchRelated).toHaveBeenCalledWith({ jurisdiction: "us", keywords: ["financial stability"], memberIds: ["F000454"], withSource: true });
  });

  it("reports each stage", async () => {
    const stages: Stage[] = [];
    await findRelated(page, deps(), ["us", "wi"], (s) => stages.push(s));
    expect(stages).toEqual([{ step: "topics" }, { step: "searching", places: ["wi", "us"] }, { step: "judging", count: 8 }]);
    const none: Stage[] = [];
    await findRelated(page, deps({ searchRelated: vi.fn(async () => []) }), ["us"], (s) => none.push(s));
    expect(none.map((s) => s.step)).toEqual(["topics", "searching"]);
  });

  it("reports places in order, whatever order they were passed", async () => {
    const r = await findRelated(page, deps({ searchRelated: vi.fn(async () => []) }), ["us", "wi"]);
    expect(r).toMatchObject({ searched: ["wi", "us"] });
  });

  it("says how many bills it checked when every bill is judged different", async () => {
    const r = await findRelated(page, deps({ judgeRelatedMany: judgeEach(() => ({ judgment: "different", votes: { agree: 2, asked: 2 } })) }), ["us"]);
    expect(r).toEqual({ state: "none", reason: "none-matched", judged: 4, keywords: KW, searched: ["us"] });
  });

  it("says the search found nothing when no bill comes back", async () => {
    const d = deps({ searchRelated: vi.fn(async () => []) });
    expect(await findRelated(page, d, ["us"])).toEqual({ state: "none", reason: "nothing-found", judged: 0, keywords: KW, searched: ["us"] });
    expect(d.judgeRelatedMany).not.toHaveBeenCalled();
  });

  it("puts stronger agreement first among bills with the same label and score", async () => {
    const two = [bill(1, "Financial Risk Act"), bill(2, "Financial Risk Review Act")];
    const d = deps({
      searchRelated: vi.fn(async () => two),
      judgeRelatedMany: judgeEach((title) => ({ judgment: "same broad area only", votes: title === "Financial Risk Act" ? { agree: 2, asked: 3 } : { agree: 2, asked: 2 } })),
    });
    const r = await findRelated(page, d, ["us"]);
    expect(r.state === "related" && r.picks.map((p) => p.billId)).toEqual(["us-119-hr-2", "us-119-hr-1"]);
  });
});

describe("findRelated: a reason cites only words the story uses", () => {
  const grid = { title: "Data centers strain the grid", text: "Story." };
  const d = () => deps({
    findIssues: vi.fn(async () => issues({ topics: ["data centers"], billTerms: ["utility ratepayer"], lawmakers: [] })),
    searchRelated: vi.fn(async () => [bill(1, "Ratepayer Protection Act", { matched: ["utility ratepayer"] })]),
    judgeRelatedMany: same,
  });

  it("a word shared only with the legislature's terms is not cited: the search-phrase sentence instead", async () => {
    const r = await findRelated(grid, d(), ["us"]);
    expect(r.state === "related" && r.picks[0]!.reason).toBe("Sidebar's search of the official records for \u201Cutility ratepayer\u201D returned this bill.");
  });

  it("a shared word that the story text uses keeps the shared-words sentence", async () => {
    const r = await findRelated({ ...grid, text: "Ratepayers will pay more." }, d(), ["us"]);
    expect(r.state === "related" && r.picks[0]!.reason).toBe("Title and story both mention: ratepayers."); // quoted as the story has it
  });
});

describe("findRelated: a judging list that fails", () => {
  const eight = Array.from({ length: 8 }, (_, i) => bill(i + 1, `Financial Risk Act ${i}`));
  const judgeThen = (second: () => never | Promise<never>, first = "same policy" as RelatedJudgment) => {
    let n = 0;
    return vi.fn(async ({ titles }: { titles: string[] }) => {
      n += 1;
      if (n === 1) return titles.map(() => ({ judgment: first, votes: { agree: 2, asked: 2 } }));
      return second();
    });
  };

  it("after a judged list, a failed list stops judging and keeps the picks so far; judged counts only judged lists", async () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    const d = deps({ searchRelated: vi.fn(async () => eight), judgeRelatedMany: judgeThen(() => { throw new Error("model gone"); }) });
    const r = await findRelated(page, d, ["us"]);
    expect(r).toMatchObject({ state: "related", judged: 4, searched: ["us"], failed: [], stopped: true });
    expect(r.state === "related" && r.picks.map((p) => p.billId)).toEqual(["us-119-hr-1", "us-119-hr-2", "us-119-hr-3"]);
    expect(error).toHaveBeenCalled();
    expect(JSON.stringify(error.mock.calls)).not.toContain(page.text.slice(0, 20));
    error.mockRestore();
  });

  it("two places: when the second place's list fails, only the place whose bills were judged is named, and the result says judging stopped", async () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    const d = deps({
      searchRelated: vi.fn(async ({ jurisdiction }: { jurisdiction: Place }) =>
        jurisdiction === "wi" ? [{ billId: "wi-2025-ab-1", title: "Financial Risk Act", sponsorId: null, matched: ["AI risk monitoring"] }] : eight.slice(0, 2)) as unknown as RelatedDeps["searchRelated"],
      judgeRelatedMany: judgeThen(() => { throw new Error("model gone"); }),
    });
    const r = await findRelated(page, d, both);
    expect(r).toMatchObject({ state: "related", judged: 1, searched: ["wi"], failed: [], stopped: true });
    error.mockRestore();
  });

  it("a search that judged every list does not say judging stopped", async () => {
    const r = await findRelated(page, deps({ searchRelated: vi.fn(async () => eight), judgeRelatedMany: same }), ["us"]);
    expect(r.state).toBe("related");
    expect(r).not.toHaveProperty("stopped");
  });

  it("the cloud path: a refused second list keeps the first list's pick", async () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    const refused = Object.assign(new Error("Cloud reading was not approved for this step. Nothing was sent."), { name: "CloudNotApprovedError" });
    const d = deps({ searchRelated: vi.fn(async () => eight), judgeRelatedMany: judgeThen(() => Promise.reject(refused)) });
    const r = await findRelated(page, d, ["us"]);
    expect(r).toMatchObject({ state: "related", judged: 4 });
    error.mockRestore();
  });

  it("when the lists judged so far picked nothing, the failure is thrown, never 'none matched'", async () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    const d = deps({ searchRelated: vi.fn(async () => eight), judgeRelatedMany: judgeThen(() => { throw new Error("model gone"); }, "different") });
    await expect(findRelated(page, d, ["us"])).rejects.toThrow("model gone");
    error.mockRestore();
  });

  it("a failed first list is thrown as before", async () => {
    const d = deps({ searchRelated: vi.fn(async () => eight), judgeRelatedMany: vi.fn(async () => { throw new Error("first gone"); }) });
    await expect(findRelated(page, d, ["us"])).rejects.toThrow("first gone");
  });
});

describe("findRelated: a subject-area match needs a second tie to the story", () => {
  // Measured 2026-11-30 on eleven real stories: with nothing but the model's "same broad area" between a search hit and
  // the screen, the state budget bill and one-word matches ("rate" → "interest rates on late taxes") were shown.
  const area = judgeEach(() => ({ judgment: "same broad area only", votes: { agree: 2, asked: 2 } }));
  const run = (found: ReturnType<typeof bill>[], judge = area) =>
    findRelated(page, deps({ findIssues: vi.fn(async () => issues({ lawmakers: [{ name: "Rep. Bill Foster" }] })), searchRelated: vi.fn(async () => found), judgeRelatedMany: judge }), ["us"]);
  const ids = (r: Awaited<ReturnType<typeof run>>) => (r.state === "related" ? r.picks.map((p) => p.billId) : r.state);

  it("is shown when the title shares two of the story's words", async () => {
    expect(ids(await run([bill(1, "Financial Risk Act", { matched: ["financial stress testing"] })]))).toEqual(["us-119-hr-1"]);
  });

  it("is not shown on one shared word", async () => {
    const r = await run([bill(2, "Financial Literacy Act", { matched: ["financial stress testing"] })]);
    expect(r).toMatchObject({ state: "none", reason: "none-matched", judged: 1 });
  });

  it("is not shown when the only tie is that a search phrase returned it", async () => {
    const r = await run([bill(3, "State finances and appropriations, constituting the executive budget act", { matched: ["AI risk monitoring"] })]);
    expect(r).toMatchObject({ state: "none", reason: "none-matched", judged: 1 });
  });

  it("is shown when the story names its sponsor, whatever the title says", async () => {
    expect(ids(await run([bill(4, "Federal Naming Standards Act", { sponsorId: "F000454" })]))).toEqual(["us-119-hr-4"]);
  });

  it("a 'same policy' verdict needs no second tie", async () => {
    const r = await run([bill(3, "State finances and appropriations, constituting the executive budget act", { matched: ["AI risk monitoring"] })], same);
    expect(ids(r)).toEqual(["us-119-hr-3"]);
    expect(r.state === "related" && r.picks[0]!.reason).toBe("Sidebar's search of the official records for \u201CAI risk monitoring\u201D returned this bill.");
  });

  it("drops only the weak ones: the rest are shown and every judged bill is counted", async () => {
    const r = await run([
      bill(1, "Financial Risk Act", { matched: ["financial stress testing"] }),
      bill(2, "Financial Literacy Act", { matched: ["financial stress testing"] }),
      bill(3, "State finances and appropriations, constituting the executive budget act", { matched: ["AI risk monitoring"] }),
    ]);
    expect(ids(r)).toEqual(["us-119-hr-1"]);
    expect(r).toMatchObject({ judged: 3 });
  });

  it("one place failed and only weak matches came back: the search is not complete, never 'no bill matches'", async () => {
    const d = deps({
      findIssues: vi.fn(async () => issues({ lawmakers: [] })),
      searchRelated: vi.fn(async ({ jurisdiction }: { jurisdiction: Place }) => {
        if (jurisdiction === "wi") throw new Error("down");
        return [bill(2, "Financial Literacy Act", { matched: ["financial stress testing"] })];
      }) as unknown as RelatedDeps["searchRelated"],
      judgeRelatedMany: area,
    });
    vi.spyOn(console, "error").mockImplementation(() => {});
    expect(await findRelated(page, d, both)).toEqual({ state: "error", searched: ["us"], failed: ["wi"] });
  });
});

describe("findRelated: 'the story names the sponsor' is checked against the story, not taken from the model", () => {
  // The model lists the lawmakers it thinks the story names. If it is wrong, that member's bills must not pass as
  // "sponsored by someone named in this story".
  const quiet = { title: "Regulators weigh new tools to watch AI financial risks", text: "Regulators said banks are exposed to AI financial risks. ".repeat(20) };
  const invented = (judge: RelatedDeps["judgeRelatedMany"]) =>
    deps({ findIssues: vi.fn(async () => issues({ lawmakers: [{ name: "Rep. Bill Foster" }] })), searchRelated: vi.fn(async () => [bill(4, "Federal Naming Standards Act", { sponsorId: "F000454" })]), judgeRelatedMany: judge });
  const area = judgeEach(() => ({ judgment: "same broad area only", votes: { agree: 2, asked: 2 } }));

  it("a lawmaker the story never names gives no second tie: the weak match is not shown", async () => {
    expect(await findRelated(quiet, invented(area), ["us"])).toMatchObject({ state: "none", reason: "none-matched", judged: 1 });
  });

  it("and never the sentence 'who is named in this story'", async () => {
    const r = await findRelated(quiet, invented(same), ["us"]);
    expect(r.state).toBe("related");
    expect(r.state === "related" && r.picks[0]!.reason).not.toContain("named in this story");
  });

  it('sponsorName is "Rep. Bill Foster" only when the surname is in the story', async () => {
    const named = await findRelated(page, invented(area), ["us"]);
    expect(named.state === "related" && named.picks[0]!.sponsorName).toBe("Rep. Bill Foster");
    const unnamed = await findRelated(quiet, invented(same), ["us"]);
    expect(unnamed.state === "related" && unnamed.picks[0]).not.toHaveProperty("sponsorName");
  });

  it("when the story does name the lawmaker, the tie and the sentence stand", async () => {
    const r = await findRelated(page, invented(area), ["us"]); // `page` has "Foster" in its headline
    expect(r.state === "related" && r.picks[0]!.reason).toContain("Sponsored by Rep. Bill Foster, who is named in this story.");
  });
});

describe("findRelated: boilerplate of official titles is not a tie", () => {
  const area = judgeEach(() => ({ judgment: "same broad area only", votes: { agree: 2, asked: 2 } }));
  const story = { title: "United States regulators weigh the authority to make a rule on AI financial risks", text: "The United States has a code of rules; members want to amend it, granting new authority. ".repeat(10) };
  const run = (title: string) => findRelated(story, deps({ findIssues: vi.fn(async () => issues({ lawmakers: [] })), searchRelated: vi.fn(async () => [bill(1, title, { matched: ["AI risk monitoring"] })]), judgeRelatedMany: area }), ["us"]);

  it("'United States Code', 'amend', 'title', 'members', 'granting rule-making authority' do not add up to two shared words", async () => {
    expect(await run("To amend title 5, United States Code, to require members to file reports")).toMatchObject({ state: "none", reason: "none-matched" });
    expect(await run("Relating to: financial literacy and granting rule-making authority")).toMatchObject({ state: "none", reason: "none-matched" }); // one real word: financial
  });

  it("two real shared words still do", async () => {
    const r = await run("To amend title 5, United States Code, on financial risks");
    expect(r.state).toBe("related");
  });
});

describe("findRelated: two-word surnames", () => {
  it("a first word that is no member's first name is treated as part of the surname and never sent", async () => {
    const d = deps({ findIssues: vi.fn(async () => issues({ topics: ["Wasserman housing plan", "rent relief"], lawmakers: [{ name: "Rep. Wasserman Schultz" }] })) });
    await findRelated(page, d, ["us"]);
    const sent = vi.mocked(d.searchRelated).mock.calls[0]![0].keywords;
    expect(sent).toEqual(["rent relief"]);
  });
});

describe("findRelated: reasons quote the story's own words", () => {
  it("cites a word as the story has it, never a clipped stem", async () => {
    const story = { title: "Small business owners want easier access to state loans", text: "Small business owners told lawmakers that access to credit is the problem. ".repeat(20) };
    const d = deps({
      findIssues: vi.fn(async () => issues({ topics: ["small business loans"], lawmakers: [] })),
      searchRelated: vi.fn(async () => [bill(1, "Small Business Access Act", { matched: ["small business loans"] })]),
      judgeRelatedMany: same,
    });
    const result = await findRelated(story, d, ["us"]);
    expect(result.state).toBe("related");
    if (result.state !== "related") return;
    expect(result.picks[0]!.reason).toBe("Title and story both mention: small, business, access.");
  });
});

describe("findRelated: an older server", () => {
  // The panel and the function are deployed separately: a function that predates `matched` must not break the search.
  it("judges bills that come back without the list of phrases that found them", async () => {
    const old = [{ billId: "us-119-s-5358", title: "Financial Artificial Intelligence Risk Reduction Act", sponsorId: null }];
    const d = deps({ searchRelated: vi.fn(async () => old) as unknown as RelatedDeps["searchRelated"], judgeRelatedMany: same });
    const result = await findRelated(page, d, ["us"]);
    expect(result.state).toBe("related");
    if (result.state !== "related") return;
    expect(result.picks.map((p) => p.billId)).toEqual(["us-119-s-5358"]);
    expect(result.picks[0]!.reason).not.toContain("returned this bill"); // no phrase is known, so none is claimed
  });
});

describe("findRelated: names stay on the device", () => {
  const sent = async (lawmaker: string, over: Partial<Issues>) => {
    const d = deps({ findIssues: vi.fn(async () => issues({ lawmakers: [{ name: lawmaker }], topics: [], billTerms: [], ...over })), searchRelated: vi.fn(async () => []) });
    const r = await findRelated(page, d, ["us"]);
    return { r, calls: vi.mocked(d.searchRelated).mock.calls.map((c) => c[0].keywords) };
  };

  it("blocks every part of a hyphenated surname", async () => {
    const { calls } = await sent("Alexandria Ocasio-Cortez", { topics: ["Ocasio-Cortez housing plan", "Cortez housing", "housing costs"] });
    expect(calls).toEqual([["housing costs"]]);
  });

  it("ignores a generational suffix", async () => {
    const { calls } = await sent("John Smith Jr.", { billTerms: ["Smith farm bill", "farm credit"] });
    expect(calls).toEqual([["farm credit"]]);
  });

  it("blocks a possessive and punctuation-joined name; over-blocking 'foster care' is deliberate", async () => {
    const { calls } = await sent("Bill Foster", { topics: ["Foster's AI bill", "Foster, AI", "Foster.AI", "foster care", "AI bill"] });
    expect(calls).toEqual([["AI bill"]]);
  });

  it("blocks a name given as one word", async () => {
    const { calls } = await sent("Foster", { topics: ["Foster plan", "stress testing"] });
    expect(calls).toEqual([["stress testing"]]);
  });

  it("sends nothing when every phrase is blocked", async () => {
    const { r, calls } = await sent("Alexandria Ocasio-Cortez", { topics: ["Ocasio housing"], billTerms: ["Cortez act"] });
    expect(calls).toEqual([]);
    expect(r).toEqual({ state: "none", reason: "not-searched", judged: 0, keywords: [], searched: [] });
  });

  it("removes every blocked word from the story words, so 'Foster' never matches a foster-care bill", async () => {
    const d = deps({ searchRelated: vi.fn(async () => [bill(1, "Foster Act")]), judgeRelatedMany: same });
    const r = await findRelated({ title: "Foster's plan for foster", text: "Story." }, d, ["us"]);
    expect(r.state === "related" && r.picks[0]!.reason).toBe("");
  });

  it("a surname given with a title or alone is blocked whole, every part", async () => {
    expect((await sent("Rep. Ocasio-Cortez", { topics: ["Ocasio housing plan", "rent costs"], billTerms: ["Cortez rent relief"] })).calls).toEqual([["rent costs"]]);
    expect((await sent("Ocasio-Cortez", { topics: ["Ocasio housing plan", "rent costs"] })).calls).toEqual([["rent costs"]]);
  });

  it("a leading title is not blocked: 'bill' stays usable for Rep. Bill Foster", async () => {
    const { calls } = await sent("Rep. Bill Foster", { topics: ["Foster AI plan"], billTerms: ["AI bill"] });
    expect(calls).toEqual([["AI bill"]]);
  });

  it("a known first name and a suffix are not blocked", async () => {
    // "Bill" is a first name in the roster (Bill Foster), so it stays usable; a first word no member has would be
    // blocked with the surname (see "two-word surnames").
    const { calls } = await sent("Bill Smith Jr.", { topics: ["Smith farm plan", "farm bill", "jr high"] });
    expect(calls).toEqual([["farm bill", "jr high"]]);
  });

  it("a name that is only a title does not throw, and blocks its own word", async () => {
    const { calls } = await sent("Rep.", { topics: ["rep roles", "tax credits"] });
    expect(calls).toEqual([["tax credits"]]);
  });

  it.each([
    ["Rep. Foster (D-Ill.)", "Foster AI plan"],
    ["Rep. Foster of Illinois", "Foster AI plan"],
    ["Sen. Baldwin, D-Wis.", "Baldwin dairy plan"],
    ["Sen. Baldwin D-Wis.", "Baldwin dairy plan"],
    ["Baldwin (D-Wis.)", "Baldwin dairy plan"],
    ["FOSTER, Bill", "Foster AI plan"],
  ])("a name with a party, state or surname-first form is still blocked: %j", async (lawmaker, phrase) => {
    const { calls } = await sent(lawmaker, { topics: [phrase, "farm credit"] });
    expect(calls).toEqual([["farm credit"]]);
  });

  it("a non-ASCII hyphen does not join a surname into one passing word", async () => {
    const { calls } = await sent("Alexandria Ocasio-Cortez", { topics: ["Ocasio\u2011Cortez resolution", "rent costs"] });
    expect(calls).toEqual([["rent costs"]]);
  });

  it("an unaccented spelling of an accented surname is blocked", async () => {
    const { calls } = await sent("Nydia Velázquez", { topics: ["Velazquez housing", "rent costs"] });
    expect(calls).toEqual([["rent costs"]]);
  });

  it("a fourth named lawmaker is blocked too; at most three member IDs are sent", async () => {
    const four: Member[] = ["Foster", "Casten", "Waters", "Liccardo"].map((last, i) => ({ id: `A00000${i}`, first: "Pat", last, nickname: null, full: `Pat ${last}`, chamber: "House", state: "IL" }));
    const d = deps({
      members: four,
      findIssues: vi.fn(async () => issues({ lawmakers: four.map((m) => ({ name: `Rep. Pat ${m.last}` })), topics: ["Liccardo AI plan", "farm credit"], billTerms: [] })),
      searchRelated: vi.fn(async () => []),
    });
    await findRelated(page, d, ["us"]);
    expect(d.searchRelated).toHaveBeenCalledWith({ jurisdiction: "us", keywords: ["farm credit"], memberIds: ["A000000", "A000001", "A000002"], withSource: true });
  });
});

describe("findRelated: judging slots and no place", () => {
  const ten = Array.from({ length: 10 }, (_, i) => bill(i + 1, `Financial Risk Act ${i}`));

  it("a place that answers gets all eight slots when the other cannot be reached", async () => {
    const searchRelated = vi.fn(async ({ jurisdiction }: { jurisdiction: "us" | "wi" }) => { if (jurisdiction === "wi") throw new Error("down"); return ten; });
    const d = deps({ searchRelated, judgeRelatedMany: same });
    const r = await findRelated(page, d, ["wi", "us"]);
    expect(vi.mocked(d.judgeRelatedMany).mock.calls.map((c) => c[0].titles.length)).toEqual([4, 4]);
    expect(r).toMatchObject({ judged: 8, failed: ["wi"] });
  });

  it("when both answer and one has no bills, the other judges only its top four", async () => {
    const d = deps({ searchRelated: vi.fn(async ({ jurisdiction }) => (jurisdiction === "wi" ? [] : ten)) });
    const r = await findRelated(page, d, ["wi", "us"]);
    expect(vi.mocked(d.judgeRelatedMany).mock.calls.map((c) => c[0].titles.length)).toEqual([4]);
    expect(r).toMatchObject({ judged: 4 });
  });

  it("with no place chosen, no model call and no search is made", async () => {
    const d = deps();
    const stages: Stage[] = [];
    expect(await findRelated(page, d, [], (s) => stages.push(s))).toEqual({ state: "none", reason: "not-searched", judged: 0, keywords: [], searched: [] });
    expect(d.findIssues).not.toHaveBeenCalled();
    expect(d.searchRelated).not.toHaveBeenCalled();
    expect(stages).toEqual([]);
  });

  // ---- Task 4: policy areas, official descriptions, headings, both answer shapes.
  const AREAS = ["Economics and Public Finance", "Science, Technology, Communications"];
  it("sends policyAreas on the us search only, and omits the field when none or for wi", async () => {
    const d = deps({ findIssues: vi.fn(async () => issues({ policyAreas: AREAS })) });
    await findRelated(page, d, both);
    expect(d.searchRelated).toHaveBeenNthCalledWith(1, { jurisdiction: "wi", keywords: KW, memberIds: [], withSource: true });
    expect(d.searchRelated).toHaveBeenNthCalledWith(2, { jurisdiction: "us", keywords: KW, memberIds: ["F000454"], withSource: true, policyAreas: AREAS });
    const none = deps({ findIssues: vi.fn(async () => issues({ policyAreas: [] })) });
    await findRelated(page, none, ["us"]);
    expect(vi.mocked(none.searchRelated).mock.calls[0]![0]).not.toHaveProperty("policyAreas");
  });

  it("accepts an object answer and a bare array alike", async () => {
    const obj = deps({ searchRelated: vi.fn(async () => ({ source: "index" as const, bills: FOUND })) });
    const arr = deps({ searchRelated: vi.fn(async () => FOUND) });
    expect(await findRelated(page, obj, ["us"])).toEqual(await findRelated(page, arr, ["us"]));
    const empty = deps({ searchRelated: vi.fn(async () => ({ source: "index" as const, bills: [] })) });
    expect(await findRelated(page, empty, ["us"])).toMatchObject({ state: "none", reason: "nothing-found" });
  });

  it("the judge gets the title plus the official description, cut to 300 characters by code point", async () => {
    const long = "\u{1F600}".repeat(400);
    const d = deps({
      searchRelated: vi.fn(async () => [
        bill(1, "Financial Risk Act", { line: "Requires stress tests of AI at banks." }),
        bill(2, "Financial Risk Act Two", { line: " financial risk act two " }),
        bill(3, "Financial Risk Act Three", { line: null }),
        bill(4, "Financial Risk Act Four", { line: long }),
        bill(5, "Financial Risk Act Five"),
      ]),
    });
    await findRelated(page, d, ["us"]);
    const titles = vi.mocked(d.judgeRelatedMany).mock.calls.flatMap((c) => c[0].titles);
    expect(titles[0]).toBe("Financial Risk Act \u2014 Requires stress tests of AI at banks.");
    expect(titles[1]).toBe("Financial Risk Act Two");
    expect(titles[2]).toBe("Financial Risk Act Three");
    expect([...titles[3]!]).toHaveLength(300);
    expect(titles[3]!.startsWith("Financial Risk Act Four \u2014 ")).toBe(true);
    expect(titles[4]).toBe("Financial Risk Act Five");
  });

  describe("a Wisconsin index candidate is shown and judged by its official description", () => {
    const area = judgeEach(() => ({ judgment: "same broad area only", votes: { agree: 2, asked: 2 } }));
    const story = { title: "School funding formula changes", text: "The school funding formula would change." };
    const budget = { billId: "wi-2025-ab-50", title: "Mike Johnson life care and early intervention services grants: allocation increased [Sec. 2490]", sponsorId: null, matched: ["school funding"], subjects: [], line: "School funding formula: revenue limit adjustment [Sec. 3201]" };
    const run = (place: Place, answer: unknown, judge = area) =>
      findRelated(story, deps({ findIssues: vi.fn(async () => issues({ topics: ["school funding"], lawmakers: [] })), searchRelated: vi.fn(async () => answer as never), judgeRelatedMany: judge }), [place]);
    it("a multi-line record shows and is judged by its best-matching line, not its first line", async () => {
      const judge = area;
      const r = await run("wi", { source: "index", bills: [budget] }, judge);
      expect(vi.mocked(judge).mock.calls.at(-1)![0].titles).toEqual([budget.line]);
      expect(r).toMatchObject({ state: "related", picks: [{ title: budget.line, reason: "Official description and story both mention: school, funding, formula." }] });
    });
    it("rule A compares the description, not the first line: a first line that shares nothing does not hide the tie, and vice versa", async () => {
      const firstOnly = { ...budget, title: "School funding formula grants", line: "Mike Johnson life care services [Sec. 2490]" };
      expect(await run("wi", { source: "index", bills: [firstOnly] })).toMatchObject({ state: "none", reason: "none-matched" });
    });
    it("a candidate with no line keeps its title", async () => {
      const r = await run("wi", { source: "index", bills: [{ ...budget, title: "School funding formula grants", line: null }] });
      expect(r).toMatchObject({ picks: [{ title: "School funding formula grants", reason: "Official description and story both mention: school, funding, formula." }] });
    });
    it("us index and Wisconsin live answers keep the title and the title wording", async () => {
      const titled = { ...budget, title: "School Funding Formula Act", line: "Revenue limits [Sec. 1]" };
      const us = await run("us", { source: "index", bills: [{ ...titled, billId: "us-119-hr-1" }] });
      expect(us).toMatchObject({ picks: [{ title: "School Funding Formula Act", reason: "Title and story both mention: school, funding, formula." }] });
      const live = await run("wi", { source: "live", bills: [titled] });
      expect(live).toMatchObject({ picks: [{ title: "School Funding Formula Act", reason: "Title and story both mention: school, funding, formula." }] });
      const bare = await run("wi", [titled]);
      expect(bare).toEqual(live);
    });
  });

  describe("an official heading", () => {
    const area = judgeEach(() => ({ judgment: "same broad area only", votes: { agree: 2, asked: 2 } }));
    const run = (place: Place, c: Record<string, unknown>) =>
      findRelated({ title: "Rent rules tighten", text: "Story." }, deps({ findIssues: vi.fn(async () => issues({ topics: ["rent rules"], lawmakers: [] })), searchRelated: vi.fn(async () => [c as never]), judgeRelatedMany: area }), [place]);
    it("heading alone does not pass a same-area verdict", async () => {
      expect(await run("us", bill(1, "Unrelated Matters Act", { subjects: ["Housing and Community Development"] }))).toMatchObject({ state: "none", reason: "none-matched" });
    });
    it("heading plus one shared title word passes, and the heading sentence comes first (us)", async () => {
      const r = await run("us", bill(1, "Rent Relief Act", { subjects: ["Housing and Community Development"], matched: ["rent rules"] }));
      expect(r).toMatchObject({ state: "related", picks: [{ reason: "Congress.gov files this bill under \u201CHousing and Community Development\u201D. Title and story both mention: rent." }] });
    });
    it("the wi heading sentence names the Wisconsin Legislature's subject index", async () => {
      const r = await run("wi", bill(1, "Rent Relief Act", { subjects: ["Landlord and tenant"] }));
      expect(r).toMatchObject({ picks: [{ reason: "The Wisconsin Legislature's subject index files this bill under \u201CLandlord and tenant\u201D. Title and story both mention: rent." }] });
    });
    it("no heading behaves as today: one shared word is not enough; a model-picked area is never a tie", async () => {
      const d = deps({ findIssues: vi.fn(async () => issues({ topics: ["rent rules"], lawmakers: [], policyAreas: ["Housing and Community Development"] })), searchRelated: vi.fn(async () => [bill(1, "Rent Relief Act")]), judgeRelatedMany: area });
      expect(await findRelated({ title: "Rent rules tighten", text: "Story." }, d, ["us"])).toMatchObject({ state: "none", reason: "none-matched" });
    });
    it("a 'different' verdict with a matched heading shows no card", async () => {
      const no = judgeEach(() => ({ judgment: "different", votes: { agree: 2, asked: 2 } }));
      const d = deps({ findIssues: vi.fn(async () => issues({ topics: ["rent rules"], lawmakers: [] })), searchRelated: vi.fn(async () => [bill(1, "Rent Relief Act", { subjects: ["Housing"], matched: ["rent rules"] })]), judgeRelatedMany: no });
      expect(await findRelated({ title: "Rent rules tighten", text: "Story." }, d, ["us"])).toMatchObject({ state: "none", reason: "none-matched" });
    });
    it("a heading plus only a boilerplate title word shows no card", async () => {
      const d = deps({ findIssues: vi.fn(async () => issues({ topics: ["rent rules"], lawmakers: [] })), searchRelated: vi.fn(async () => [bill(1, "Amend Unrelated Matters Act", { subjects: ["Housing"] })]), judgeRelatedMany: area });
      const r = await findRelated({ title: "Lawmakers amend rent rules", text: "Story." }, d, ["us"]);
      expect(r).toMatchObject({ state: "none", reason: "none-matched" });
    });
    it.each([["not an array", "Housing"], ["an empty string", [""]], ["a number", [123]], ["blanks", ["  "]], ["null", null]])("malformed subjects (%s) are no heading: same result as no subjects, no heading sentence", async (_n, subjects) => {
      const base = bill(1, "Rent Relief Act", { matched: ["rent rules"] });
      const without = await run("us", base);
      const withBad = await run("us", { ...base, subjects });
      expect(withBad).toEqual(without);
      expect(withBad.state).toBe("none"); // one shared word alone still fails rule A
      const shared2 = await run("us", bill(2, "Rent Rules Relief Act", { subjects }));
      expect(shared2.state === "related" && shared2.picks[0]!.reason).not.toContain("files this bill under");
    });
    describe("the heading must be a second, independent fact", () => {
      const RATES = "Interest, dividends, interest rates";
      const utility = (c: Record<string, unknown>, judge = area) =>
        findRelated({ title: "Utility rates rise again", text: "The utility asked to raise its rate." }, deps({ findIssues: vi.fn(async () => issues({ topics: ["utility rates"], lawmakers: [] })), searchRelated: vi.fn(async () => [c as never]), judgeRelatedMany: judge }), ["us"]);
      it("a heading whose words include the only shared title word is one fact, not two: no card (decision 023's counterexample)", async () => {
        expect(await utility(bill(1, "Interest Rates on Late Taxes Act", { subjects: [RATES], matched: ["utility rates"] }))).toMatchObject({ state: "none", reason: "none-matched" });
      });
      it("a heading plus a shared title word that is not in the heading is two ties: card, heading sentence first", async () => {
        const r = await utility(bill(1, "Utility Shutoff Protection Act", { subjects: [RATES] }));
        expect(r).toMatchObject({ state: "related", picks: [{ match: "same area", reason: `Congress.gov files this bill under \u201C${RATES}\u201D. Title and story both mention: utility.` }] });
      });
      it("a heading that did not count as a tie is not cited, even when a same-policy verdict shows the card", async () => {
        const r = await utility(bill(1, "Interest Rates on Late Taxes Act", { subjects: [RATES] }), same);
        expect(r).toMatchObject({ state: "related", picks: [{ match: "same policy", reason: "Title and story both mention: rate." }] });
      });
    });
    it("a same-policy verdict still shows a bill with no heading and no tie, with no heading sentence", async () => {
      const d = deps({ searchRelated: vi.fn(async () => [bill(1, "Federal Naming Standards Act", { matched: ["AI risk monitoring"] })]), judgeRelatedMany: same });
      const r = await findRelated(page, d, ["us"]);
      expect(r.state === "related" && r.picks[0]!.reason).not.toContain("files this bill under");
    });
  });

  describe("one search phrase is one tie", () => {
    const area = judgeEach(() => ({ judgment: "same broad area only", votes: { agree: 2, asked: 2 } }));
    const run = (topics: string[], story: { title: string; text: string }, title: string) =>
      findRelated(story, deps({ findIssues: vi.fn(async () => issues({ topics, lawmakers: [] })), searchRelated: vi.fn(async () => [bill(1, title, { matched: [topics[0]!] })]), judgeRelatedMany: area }), ["us"]);
    const utility = { title: "Utility seeks rate increase", text: "The utility asked regulators for a rate increase." };
    it("two shared words that are both words of one phrase are one tie: no card (S4, veterans' compensation)", async () => {
      expect(await run(["rate increase"], utility, "To provide for an annual increase in the rates of veterans' compensation")).toMatchObject({ state: "none", reason: "none-matched" });
    });
    it("a hyphenated compound split in two is one phrase, one tie: no card (S9, insulin cost sharing)", async () => {
      const story = { title: "Food stamp cost-sharing shifts to the state", text: "The cost-sharing change." };
      expect(await run(["Food stamp cost-sharing"], story, "Insulin cost sharing cap set")).toMatchObject({ state: "none", reason: "none-matched" });
    });
    it("three shared words all from one phrase are still one tie: no card", async () => {
      const story = { title: "Water rate increase approved", text: "A water rate increase." };
      expect(await run(["water rate increase"], story, "Water Rate Increase Review Act")).toMatchObject({ state: "none", reason: "none-matched" });
    });
    it("two shared words from two different phrases are two ties: card", async () => {
      const r = await run(["rate increase", "utility bills"], utility, "Utility Rate Relief Act");
      expect(r).toMatchObject({ state: "related", picks: [{ match: "same area", reason: "Title and story both mention: utility, rate." }] });
    });
    it("one word from a phrase plus one word in no phrase are two ties: card", async () => {
      const r = await run(["rate increase"], utility, "Utility Rate Relief Act");
      expect(r).toMatchObject({ state: "related", picks: [{ match: "same area", reason: "Title and story both mention: utility, rate." }] });
    });
  });

  it("description boilerplate is not a tie: a bill sharing only \u201Ccreated\u201D and \u201Creport\u201D shows no card", async () => {
    const area = judgeEach(() => ({ judgment: "same broad area only", votes: { agree: 2, asked: 2 } }));
    const d = deps({ findIssues: vi.fn(async () => issues({ topics: ["office spending"], lawmakers: [] })), searchRelated: vi.fn(async () => [bill(1, "Audit report created")]), judgeRelatedMany: area });
    expect(await findRelated({ title: "New report created by auditors", text: "A report was created." }, d, ["us"])).toMatchObject({ state: "none", reason: "none-matched" });
  });
});
