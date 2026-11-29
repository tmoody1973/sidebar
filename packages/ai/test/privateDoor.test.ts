import { beforeEach, expect, it, vi } from "vitest";
import { createLedger, memoryStore } from "@sidebar/core";
import { firebaseAiMock, getGenerativeModel, respond, setLanguageModel } from "./fakes";

vi.mock("firebase/ai", () => firebaseAiMock);

const ai = await import("../src/index");

beforeEach(() => {
  vi.clearAllMocks();
  ai.initAi({ app: {} as never, ledger: createLedger(memoryStore()), cloudAllowed: async () => false });
  setLanguageModel("available");
});

type Params = { mode: string; onDeviceParams?: { promptOptions?: { responseConstraint?: unknown } } };

// Models are created per ask, so initAi no longer shows the private door's models: check the ones each call makes.
async function modelsMadeBy(call: () => Promise<unknown>): Promise<Params[]> {
  const before = getGenerativeModel.mock.calls.length;
  await call();
  return getGenerativeModel.mock.calls.slice(before).map((c) => (c as unknown[])[1] as Params);
}

const calls: [string, string[], () => Promise<unknown>][] = [
  ["checkCandidates", [JSON.stringify({ kinds: ["US bill"] })], () => ai.checkCandidates({ items: [{ raw: "H.R. 2", snippet: "x" }] })],
  ["checkTitleFits", [JSON.stringify({ fit: "fits" }), JSON.stringify({ fit: "fits" })], () => ai.checkTitleFits([{ snippet: "x", officialTitle: "y" }])],
  ["findIssues", [JSON.stringify({ topics: ["ai"], jurisdiction: "US", lawmakers: [] })], () => ai.findIssues({ headline: "h", text: "t" })],
  ["judgeRelatedMany", [JSON.stringify({ bill1: "different" }), JSON.stringify({ bill1: "different" })], () => ai.judgeRelatedMany({ headline: "h", text: "t", titles: ["One Act"] })],
];

it.each(calls)("%s creates only ONLY_ON_DEVICE models with a nullable-free answer format", async (_name, answers, call) => {
  answers.forEach((a) => respond(a));
  const models = await modelsMadeBy(call);
  expect(models.length).toBeGreaterThan(0);
  for (const m of models) {
    expect(m.mode).toBe("only_on_device");
    const constraint = m.onDeviceParams?.promptOptions?.responseConstraint;
    expect(constraint).toBeDefined();
    expect(JSON.stringify(constraint)).not.toMatch(/"nullable"\s*:/);
  }
});
