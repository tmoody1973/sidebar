import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { createLedger, memoryStore } from "@sidebar/core";
import { firebaseAiMock, generateContent, getGenerativeModel, respond, setLanguageModel } from "./fakes";

vi.mock("firebase/ai", () => firebaseAiMock);

const ai = await import("../src/index");
let ledger = createLedger(memoryStore());
let allowed = true;
const DESCRIBES = "The article's text (4,210 characters) and its headline, to Google's cloud model.";
const LATER = "Part of the same approved cloud step.";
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
  ledger = createLedger(memoryStore());
  ai.initAi({ app: {} as never, ledger, config, cloudAllowed: async () => allowed });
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
    expect(rows.map((r) => r.sent)).toEqual([DESCRIBES, LATER, LATER]);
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
