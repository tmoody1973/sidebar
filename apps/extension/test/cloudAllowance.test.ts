// M13: the consented door's call allowances (packages/ai consented.ts ALLOWANCE) against the REAL pipeline and the
// REAL related search. Nothing here stands in for the door: only the Firebase AI SDK (firebase/ai) is faked, as in
// packages/ai's own tests. If the pipeline or the related search gains a round without the allowance being raised,
// the door refuses it with CloudNotApprovedError and this test fails, instead of the read failing in front of a reader.
import { beforeEach, describe, expect, it, vi } from "vitest";
import { createLedger, fromCongressGov, MEMBERS_US, memoryStore, type BillRecord } from "@sidebar/core";
import { fixture } from "../../../packages/core/test/load";
import { firebaseAiMock, generateContent } from "../../../packages/ai/test/fakes";

vi.mock("firebase/ai", () => firebaseAiMock);

const ai = await import("@sidebar/ai");
const { runPipeline } = await import("../src/panel/pipeline");
const { findRelated } = await import("../src/panel/related");

const NOW = new Date("2025-07-10T12:00:00Z");
const record = (title: string): BillRecord => ({
  ...fromCongressGov(fixture("congress-hr1.json"), fixture("congress-hr1-actions.json"), fixture("congress-hr1-summaries.json"), fixture("congress-hr1-cosponsors.json"), NOW, fixture("congress-hr1-titles.json")),
  title,
  otherTitles: [],
  summaryText: null,
});
const pad = (s: string) => `${s} ${"The story continues with more reporting on the debate in Washington. ".repeat(4)}`;
// Two bill numbers. The story's date gives the 119th Congress; neither sentence states a session.
const STORY = {
  title: "Congress weighs farm support and border funding",
  text: pad("The House passed H.R. 1 on Thursday to fund farm support programs. The Senate took up S. 5 on Friday to pay for border funding."),
  published: "2025-07-04T10:00:00Z",
};

// The cloud model, by prompt: a list of kinds, title fits, the story's topics, related judgments. Every vote agrees.
function cloudAnswers() {
  const { promptCheckCandidate, promptFindIssues, promptJudgeRelated } = ai.DEFAULT_AI_CONFIG;
  const bills = (answer: string) => Object.fromEntries(Array.from({ length: 10 }, (_, k) => [`bill${k + 1}`, answer]));
  generateContent.mockImplementation(async (prompt: string) => {
    const answer = prompt.startsWith(promptCheckCandidate)
      ? { kinds: Array(10).fill("US bill") }
      : prompt.startsWith(promptFindIssues)
        ? { topics: ["farm support"], billTerms: [], jurisdiction: "US", lawmakers: [] }
        : prompt.startsWith(promptJudgeRelated)
          ? bills("same policy")
          : bills("fits");
    return { response: { text: () => JSON.stringify(answer), inferenceSource: "in_cloud" } };
  });
}

// Counts each Reader method call made with one approval; the calls themselves go to the real door.
function counted(reader: ReturnType<typeof ai.cloudReader>) {
  const calls: Record<string, number> = {};
  const wrap = <A extends unknown[], R>(name: string, f: (...a: A) => Promise<R>) => (...a: A) => ((calls[name] = (calls[name] ?? 0) + 1), f(...a));
  return {
    calls,
    reader: {
      checkCandidates: wrap("checkCandidates", reader.checkCandidates),
      checkTitleFits: wrap("checkTitleFits", reader.checkTitleFits),
      findIssues: wrap("findIssues", reader.findIssues),
      judgeRelatedMany: wrap("judgeRelatedMany", reader.judgeRelatedMany),
    },
  };
}

beforeEach(() => {
  vi.clearAllMocks();
  generateContent.mockReset();
  ai.initAi({ app: {} as never, ledger: createLedger(memoryStore()), cloudAllowed: async () => true });
  cloudAnswers();
});

describe("one approval covers the real pipeline's worst case, and the real related search", () => {
  it("read: two bill numbers, the first lookup round does not fit one of them, a second round runs: 1 + 2 calls, none refused", async () => {
    const approval = ai.approveCloudStep("read", "test read");
    const { calls, reader } = counted(ai.cloudReader(approval));
    // Lookups, in order: round 1 H.R. 1 (found), round 1 S. 5 (not found: no fit), round 2 S. 5 in the previous Congress (found).
    const lookups: string[] = [];
    const lookupBill = async (billId: string) => {
      lookups.push(billId);
      if (lookups.length === 2) throw Object.assign(new Error("no such bill"), { code: "functions/not-found" });
      return record(lookups.length === 1 ? "Farm Support Programs" : "Border Funding Programs");
    };
    const result = await runPipeline(STORY, { ...reader, lookupBill, online: true, now: NOW });
    ai.finishCloudStep(approval);
    expect(lookups).toHaveLength(3); // the worst case really ran: a second lookup round
    expect(calls).toEqual({ checkCandidates: 1, checkTitleFits: 2 });
    expect(result.state).toBe("results");
    expect(result.state === "results" && result.cards.filter((c) => c.kind === "card")).toHaveLength(2);
    expect(generateContent).toHaveBeenCalledTimes(5); // 1 list of kinds, then 2 agreeing asks in each of the 2 rounds
  });

  it("related: one findIssues and two judgeRelatedMany lists (one place, eight bills), none refused", async () => {
    const approval = ai.approveCloudStep("related", "test related");
    const { calls, reader } = counted(ai.cloudReader(approval));
    const searchRelated = async () => Array.from({ length: 8 }, (_, i) => ({ billId: `us-119-hr-${i + 10}`, title: `Farm Support Act ${i}`, sponsorId: null, matched: ["farm support"] }));
    const related = await findRelated(STORY, { members: MEMBERS_US, ...reader, searchRelated }, ["us"]);
    ai.finishCloudStep(approval);
    expect(calls).toEqual({ findIssues: 1, judgeRelatedMany: 2 });
    expect(related.state).toBe("related");
  });
});
