import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { createLedger, memoryStore } from "@sidebar/core";
import { firebaseAiMock, generateContent, getGenerativeModel, respond, setLanguageModel } from "./fakes";

vi.mock("firebase/ai", () => firebaseAiMock);

const ai = await import("../src/index");
const { setState } = await import("../src/state");
let ledger = createLedger(memoryStore());
let allowed = true;
let beforeAllowed: (() => void) | null = null;
const DESCRIBES = "The article's text (4,210 characters) and its headline, to Google's cloud model.";
// A later request of a step says what THAT request carried (the first row carries the approval's own description).
const FITS_LATER = "Part of the same approved cloud step: the sentences around each bill number that matched an official record, sent again with that record's official titles and the start of its summary.";
const JUDGE_LATER = "Part of the same approved cloud step: the headline and the first 2,500 characters of the article, sent again with the official titles and descriptions of the bills the search found.";
const config = { ...ai.DEFAULT_AI_CONFIG, cloudReadModelName: "read-model-under-test" };

type Opts = { mode: string; inCloudParams?: { model: string; generationConfig?: { responseMimeType?: string; responseSchema?: unknown } } };
let initModels: Opts[] = [];
const modelOpts = () => getGenerativeModel.mock.calls.map((call) => (call as unknown[])[1] as Opts);

const candidates = { items: [{ raw: "H.R. 2", snippet: "The House passed H.R. 2." }, { raw: "S. 5", snippet: "The Senate took up S. 5." }], headline: "Border bills" };
const fits = [
  { snippet: "border bill", officialTitle: "Secure the Border Act" },
  { snippet: "energy bill", officialTitle: "Lower Energy Costs Act" },
];

beforeEach(() => {
  vi.clearAllMocks();
  generateContent.mockReset();
  allowed = true;
  beforeAllowed = null;
  ledger = createLedger(memoryStore());
  ai.initAi({ app: {} as never, ledger, config, cloudAllowed: async () => (beforeAllowed?.(), allowed) });
  initModels = modelOpts(); // models initAi made; cleared so each test sees only the models its asks create
  getGenerativeModel.mockClear();
  setLanguageModel("unavailable");
});

describe("consented cloud reader", () => {
  it("has the same default cloud read model as the summary model", () => {
    expect(ai.DEFAULT_AI_CONFIG.cloudReadModelName).toBe(ai.DEFAULT_AI_CONFIG.cloudModelName);
  });

  it("initAi creates no cloud model", () => {
    expect(initModels.length).toBeGreaterThan(0);
    expect(initModels.every((o) => o.mode === "only_on_device" && !o.inCloudParams)).toBe(true);
    expect(generateContent).not.toHaveBeenCalled();
  });

  it("refuses a forged approval: nothing sent, nothing written", async () => {
    const forged = { id: "forged", step: "read" } as const;
    await expect(ai.cloudReader(forged).checkCandidates(candidates)).rejects.toBeInstanceOf(ai.CloudNotApprovedError);
    expect(getGenerativeModel).not.toHaveBeenCalled();
    expect(generateContent).not.toHaveBeenCalled();
    expect(await ledger.list()).toEqual([]);
  });

  it("refuses a copy of a real approval", async () => {
    const real = ai.approveCloudStep("read", DESCRIBES);
    await expect(ai.cloudReader({ ...real }).checkCandidates(candidates)).rejects.toBeInstanceOf(ai.CloudNotApprovedError);
    expect(generateContent).not.toHaveBeenCalled();
    expect(await ledger.list()).toEqual([]);
  });

  it("keeps the description off the approval the UI holds, and the approval cannot be altered", () => {
    const approval = ai.approveCloudStep("related", DESCRIBES);
    expect(Object.keys(approval).sort()).toEqual(["id", "step"]);
    expect(Object.isFrozen(approval)).toBe(true);
  });

  it("refuses a finished approval", async () => {
    const approval = ai.approveCloudStep("read", DESCRIBES);
    ai.finishCloudStep(approval);
    await expect(ai.cloudReader(approval).checkCandidates(candidates)).rejects.toBeInstanceOf(ai.CloudNotApprovedError);
    expect(generateContent).not.toHaveBeenCalled();
    expect(await ledger.list()).toEqual([]);
  });

  it("refuses when the reader chose On-device only: nothing sent, nothing written", async () => {
    allowed = false;
    const approval = ai.approveCloudStep("read", DESCRIBES);
    await expect(ai.cloudReader(approval).checkCandidates(candidates)).rejects.toBeInstanceOf(ai.CloudNotApprovedError);
    expect(getGenerativeModel).not.toHaveBeenCalled();
    expect(generateContent).not.toHaveBeenCalled();
    expect(await ledger.list()).toEqual([]);
  });

  it("checks the AI mode again on every ask", async () => {
    const approval = ai.approveCloudStep("read", DESCRIBES);
    const reader = ai.cloudReader(approval);
    respond(JSON.stringify({ kinds: ["US bill", "US bill"] }), "in_cloud");
    await reader.checkCandidates(candidates);
    allowed = false;
    await expect(reader.checkTitleFits(fits)).rejects.toBeInstanceOf(ai.CloudNotApprovedError);
    expect(generateContent).toHaveBeenCalledTimes(1);
    expect(await ledger.list()).toHaveLength(1);
  });

  it("an approved read: 1 + 2 cloud calls, one group, counted once, the first row says what was sent", async () => {
    const approval = ai.approveCloudStep("read", DESCRIBES);
    const reader = ai.cloudReader(approval);
    respond(JSON.stringify({ kinds: ["US bill", "US bill"] }), "in_cloud");
    respond(JSON.stringify({ bill1: "fits", bill2: "does not fit" }), "in_cloud");
    respond(JSON.stringify({ bill1: "fits", bill2: "does not fit" }), "in_cloud");
    expect(await reader.checkCandidates(candidates)).toEqual([
      { isBill: true, jurisdiction: "US" },
      { isBill: true, jurisdiction: "US" },
    ]);
    expect(await reader.checkTitleFits(fits)).toEqual([
      { fit: "fits", votes: { agree: 2, asked: 2 } },
      { fit: "does not fit", votes: { agree: 2, asked: 2 } },
    ]);

    expect(generateContent).toHaveBeenCalledTimes(3);
    const opts = modelOpts();
    expect(opts).toHaveLength(3); // a new model per call
    for (const o of opts) {
      expect(o.mode).toBe("only_in_cloud");
      expect(o.inCloudParams?.model).toBe("read-model-under-test");
      expect(o.inCloudParams?.generationConfig?.responseMimeType).toBe("application/json");
      expect(o.inCloudParams?.generationConfig?.responseSchema).toBeTruthy();
    }

    const rows = [...(await ledger.list())].reverse(); // oldest first
    expect(rows.map((r) => r.task)).toEqual([
      "Check bill numbers in context",
      "Check the official titles fit (ask 1 of up to 3, answers rotated)",
      "Check the official titles fit (ask 2 of up to 3, answers rotated)",
    ]);
    for (const r of rows) expect(r).toMatchObject({ where: "cloud", door: "private", group: approval.id });
    expect(rows.map((r) => r.sent)).toEqual([DESCRIBES, FITS_LATER, FITS_LATER]);
    expect((await ledger.totals()).articleTextSent).toBe(1);
  });

  it("an approved related search: the judging rows say the article text went again, with the bills' titles", async () => {
    const reader = ai.cloudReader(ai.approveCloudStep("related", DESCRIBES));
    respond(JSON.stringify({ topics: ["border security"], jurisdiction: "US", lawmakers: [] }), "in_cloud");
    respond(JSON.stringify({ bill1: "same policy" }), "in_cloud");
    respond(JSON.stringify({ bill1: "same policy" }), "in_cloud");
    await reader.findIssues({ headline: "Border bills", text: "Story text." });
    await reader.judgeRelatedMany({ headline: "Border bills", text: "Story text.", titles: ["A bill"] });
    const rows = [...(await ledger.list())].reverse(); // oldest first
    expect(rows.map((r) => r.sent)).toEqual([DESCRIBES, JUDGE_LATER, JUDGE_LATER]);
    expect((await ledger.totals()).articleTextSent).toBe(1);
  });

  it("a cloud error still writes a cloud row with the error sentence, then rethrows", async () => {
    const approval = ai.approveCloudStep("read", DESCRIBES);
    const quota = new Error("[429] quota exceeded");
    generateContent.mockRejectedValueOnce(quota);
    await expect(ai.cloudReader(approval).checkCandidates(candidates)).rejects.toBe(quota);
    const rows = await ledger.list();
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ where: "cloud", door: "private", group: approval.id, task: "Check bill numbers in context", sent: `${DESCRIBES} The cloud model returned an error.` });
    expect((await ledger.totals()).articleTextSent).toBe(1);
  });

  it("a later request that fails still says what it carried, then that the model returned an error", async () => {
    const reader = ai.cloudReader(ai.approveCloudStep("read", DESCRIBES));
    respond(JSON.stringify({ kinds: ["US bill", "US bill"] }), "in_cloud");
    generateContent.mockRejectedValueOnce(new Error("503 from the cloud"));
    await reader.checkCandidates(candidates);
    await expect(reader.checkTitleFits(fits)).rejects.toThrow("503 from the cloud");
    const rows = [...(await ledger.list())].reverse(); // oldest first
    expect(rows.map((r) => r.sent)).toEqual([DESCRIBES, FITS_LATER.replace(/\.$/, ". The cloud model returned an error.")]);
    for (const r of rows) expect(r).toMatchObject({ where: "cloud", door: "private" });
  });

  it("two approvals are two groups, counted twice", async () => {
    const read = ai.approveCloudStep("read", DESCRIBES);
    const related = ai.approveCloudStep("related", "The article's text, to look for related bills.");
    respond(JSON.stringify({ kinds: ["US bill", "US bill"] }), "in_cloud");
    await ai.cloudReader(read).checkCandidates(candidates);
    respond(JSON.stringify({ topics: ["border security"], jurisdiction: "US", lawmakers: [] }), "in_cloud");
    await ai.cloudReader(related).findIssues({ headline: "Border bills", text: "Story text." });
    const rows = [...(await ledger.list())].reverse();
    expect(rows.map((r) => r.group)).toEqual([read.id, related.id]);
    expect(rows.map((r) => r.sent)).toEqual([DESCRIBES, "The article's text, to look for related bills."]);
    expect(read.id).not.toBe(related.id);
    expect((await ledger.totals()).articleTextSent).toBe(2);
  });
});

const kinds = () => respond(JSON.stringify({ kinds: ["US bill", "US bill"] }), "in_cloud");
const fitPair = () => {
  respond(JSON.stringify({ bill1: "fits", bill2: "fits" }), "in_cloud");
  respond(JSON.stringify({ bill1: "fits", bill2: "fits" }), "in_cloud");
};
const story = { headline: "Border bills", text: "Story text." };
const issues = () => respond(JSON.stringify({ topics: ["border security"], jurisdiction: "US", lawmakers: [] }), "in_cloud");
const judged = () => {
  respond(JSON.stringify({ bill1: "same policy" }), "in_cloud");
  respond(JSON.stringify({ bill1: "same policy" }), "in_cloud");
};
async function expectRefusedAndNothingNew(call: Promise<unknown>, sends: number, rows: number) {
  await expect(call).rejects.toBeInstanceOf(ai.CloudNotApprovedError);
  expect(generateContent).toHaveBeenCalledTimes(sends);
  expect(await ledger.list()).toHaveLength(rows);
}

describe("an approval covers only its own step and a fixed number of calls", () => {
  it("a read approval refuses the related step's calls: nothing sent, nothing written", async () => {
    const reader = ai.cloudReader(ai.approveCloudStep("read", DESCRIBES));
    await expectRefusedAndNothingNew(reader.findIssues(story), 0, 0);
    await expectRefusedAndNothingNew(reader.judgeRelatedMany({ ...story, titles: ["A bill"] }), 0, 0);
    expect(getGenerativeModel).not.toHaveBeenCalled();
  });

  it("a related approval refuses the read step's calls: nothing sent, nothing written", async () => {
    const reader = ai.cloudReader(ai.approveCloudStep("related", DESCRIBES));
    await expectRefusedAndNothingNew(reader.checkCandidates(candidates), 0, 0);
    await expectRefusedAndNothingNew(reader.checkTitleFits(fits), 0, 0);
    expect(getGenerativeModel).not.toHaveBeenCalled();
  });

  it("a read approval allows one checkCandidates and two checkTitleFits, then refuses", async () => {
    const reader = ai.cloudReader(ai.approveCloudStep("read", DESCRIBES));
    kinds();
    await reader.checkCandidates(candidates);
    await expectRefusedAndNothingNew(reader.checkCandidates(candidates), 1, 1);
    fitPair();
    await reader.checkTitleFits(fits);
    fitPair();
    await reader.checkTitleFits(fits);
    await expectRefusedAndNothingNew(reader.checkTitleFits(fits), 5, 5);
  });

  it("a related approval allows exactly one findIssues and two judgeRelatedMany", async () => {
    const reader = ai.cloudReader(ai.approveCloudStep("related", DESCRIBES));
    issues();
    await reader.findIssues(story);
    await expectRefusedAndNothingNew(reader.findIssues(story), 1, 1);
    judged();
    expect(await reader.judgeRelatedMany({ ...story, titles: ["A bill"] })).toHaveLength(1);
    judged();
    expect(await reader.judgeRelatedMany({ ...story, titles: ["A bill"] })).toHaveLength(1);
    await expectRefusedAndNothingNew(reader.judgeRelatedMany({ ...story, titles: ["A bill"] }), 5, 5);
  });

  it("counts per approval, not per reader: a second reader on the same approval gets no fresh allowance", async () => {
    const approval = ai.approveCloudStep("read", DESCRIBES);
    kinds();
    await ai.cloudReader(approval).checkCandidates(candidates);
    await expectRefusedAndNothingNew(ai.cloudReader(approval).checkCandidates(candidates), 1, 1);
  });

  it("a fresh approval starts from zero", async () => {
    kinds();
    await ai.cloudReader(ai.approveCloudStep("read", DESCRIBES)).checkCandidates(candidates);
    kinds();
    await ai.cloudReader(ai.approveCloudStep("read", DESCRIBES)).checkCandidates(candidates);
    expect(generateContent).toHaveBeenCalledTimes(2);
  });

  it("a refused extra call does not use up or revoke the calls still allowed", async () => {
    const reader = ai.cloudReader(ai.approveCloudStep("read", DESCRIBES));
    kinds();
    await reader.checkCandidates(candidates);
    await expectRefusedAndNothingNew(reader.checkCandidates(candidates), 1, 1);
    await expectRefusedAndNothingNew(reader.findIssues(story), 1, 1);
    fitPair();
    await reader.checkTitleFits(fits);
    fitPair();
    await reader.checkTitleFits(fits);
    expect(generateContent).toHaveBeenCalledTimes(5);
  });
});

describe("consented ask robustness", () => {
  it("refuses when the step is finished while the AI mode is being read", async () => {
    const approval = ai.approveCloudStep("read", DESCRIBES);
    beforeAllowed = () => ai.finishCloudStep(approval);
    await expectRefusedAndNothingNew(ai.cloudReader(approval).checkCandidates(candidates), 0, 0);
    expect(getGenerativeModel).not.toHaveBeenCalled();
  });

  it("refuses when no cloudAllowed was given at all", async () => {
    setState({ ai: {} as never, ledger, config });
    await expectRefusedAndNothingNew(ai.cloudReader(ai.approveCloudStep("read", DESCRIBES)).checkCandidates(candidates), 0, 0);
    expect(getGenerativeModel).not.toHaveBeenCalled();
  });

  it("a response with no inferenceSource is logged as cloud", async () => {
    generateContent.mockResolvedValueOnce({ response: { text: () => JSON.stringify({ kinds: ["US bill", "US bill"] }), inferenceSource: undefined } });
    await ai.cloudReader(ai.approveCloudStep("read", DESCRIBES)).checkCandidates(candidates);
    expect((await ledger.list())[0]!.where).toBe("cloud");
  });

  it("a response the SDK reports as on-device is logged as on-device and is not counted as article text sent", async () => {
    respond(JSON.stringify({ kinds: ["US bill", "US bill"] }), "on_device");
    await ai.cloudReader(ai.approveCloudStep("read", DESCRIBES)).checkCandidates(candidates);
    expect((await ledger.list())[0]!.where).toBe("on-device");
    expect((await ledger.totals()).articleTextSent).toBe(0);
  });

  it("if the ledger cannot write the error row, the model's own error is still the one thrown", async () => {
    const quota = new Error("[429] quota exceeded");
    const disk = new Error("ledger write failed");
    const broken = { ...createLedger(memoryStore()), append: () => Promise.reject(disk) };
    ai.initAi({ app: {} as never, ledger: broken, config, cloudAllowed: async () => true });
    const logged = vi.spyOn(console, "error").mockImplementation(() => {});
    generateContent.mockRejectedValueOnce(quota);
    await expect(ai.cloudReader(ai.approveCloudStep("read", DESCRIBES)).checkCandidates(candidates)).rejects.toBe(quota);
    expect(logged).toHaveBeenCalledWith(expect.any(String), disk);
    logged.mockRestore();
  });
});

describe("consented door source", () => {
  const dir = join(import.meta.dirname, "../src");
  const files = readdirSync(dir).filter((f) => f.endsWith(".ts"));
  const read = (f: string) => readFileSync(join(dir, f), "utf8");

  it("only consented.ts pairs the reader engine with a cloud-only model", () => {
    expect(files.filter((f) => /makeReader/.test(read(f)) && /ONLY_IN_CLOUD/.test(read(f)))).toEqual(["consented.ts"]);
  });

  it("consented.ts does not import the private door", () => {
    expect(read("consented.ts")).not.toMatch(/from\s+["']\.\/private["']/);
  });
});
