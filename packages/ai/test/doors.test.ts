import { readFileSync } from "node:fs";
import { join } from "node:path";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { createLedger, memoryStore } from "@sidebar/core";
import { firebaseAiMock, generateContent, getGenerativeModel, respond, setLanguageModel } from "./fakes";

vi.mock("firebase/ai", () => firebaseAiMock);

const ai = await import("../src/index");
let ledger = createLedger(memoryStore());

beforeEach(() => {
  vi.clearAllMocks();
  ledger = createLedger(memoryStore());
  ai.initAi({ app: {} as never, ledger });
  setLanguageModel("available");
});

describe("private door", () => {
  it("checkCandidates asks once for every reference and keeps the order", async () => {
    respond(JSON.stringify({ kinds: ["US bill", "not a bill"] }));
    const checks = await ai.checkCandidates({
      items: [{ raw: "H.R. 2", snippet: "In 2023 the House passed H.R. 2." }, { raw: "S. 5", snippet: "Section S. 5 of the report." }],
      dateline: "May 11, 2023",
      headline: "House passes border bill",
    });
    expect(checks).toEqual([
      { isBill: true, jurisdiction: "US" },
      { isBill: false, jurisdiction: "unclear" },
    ]);
    expect(generateContent).toHaveBeenCalledTimes(1);
    const prompt = String(generateContent.mock.calls[0]![0]);
    expect(prompt).toContain("REFERENCE 1: H.R. 2");
    expect(prompt).toContain("REFERENCE 2: S. 5");
    expect(prompt.split("In 2023 the House passed H.R. 2.").length).toBe(2);
    expect(prompt.split("HEADLINE: House passes border bill").length).toBe(2);
    expect(prompt.split("DATELINE: May 11, 2023").length).toBe(2);
    const [row] = await ledger.list();
    expect(row).toMatchObject({ where: "on-device", door: "private", sent: "Nothing" });
  });

  it("hands Chrome an answer format with no 'nullable' (it changed answers, 2026-11-29)", async () => {
    respond(JSON.stringify({ kinds: ["US bill"] }));
    await ai.checkCandidates({ items: [{ raw: "H.R. 2", snippet: "x" }] });
    const params = (getGenerativeModel.mock.calls.at(-1) as unknown[])[1] as { onDeviceParams: { promptOptions: { responseConstraint: unknown } } };
    expect(JSON.stringify(params.onDeviceParams.promptOptions.responseConstraint)).not.toContain("nullable");
  });

  it("checkCandidates makes only a garbled or missing entry 'not a bill'", async () => {
    respond(JSON.stringify({ kinds: ["Wisconsin bill", 7] }));
    const two = [{ raw: "AB 1", snippet: "a" }, { raw: "AB 2", snippet: "b" }];
    expect(await ai.checkCandidates({ items: two })).toEqual([
      { isBill: true, jurisdiction: "Wisconsin" },
      { isBill: false, jurisdiction: "unclear" },
    ]);
    respond(JSON.stringify({ kinds: ["other state bill"] })); // a list too short
    expect(await ai.checkCandidates({ items: two })).toEqual([
      { isBill: true, jurisdiction: "other state" },
      { isBill: false, jurisdiction: "unclear" },
    ]);
  });

  it("checkCandidates asks for one list with exactly one kind per reference", async () => {
    respond(JSON.stringify({ kinds: ["US bill", "US bill", "unclear"] }));
    expect((await ai.checkCandidates({ items: [{ raw: "H.R. 1", snippet: "a" }, { raw: "H.R. 2", snippet: "b" }, { raw: "H.R. 3", snippet: "c" }] }))[2]).toEqual({ isBill: true, jurisdiction: "unclear" });
    const params = (getGenerativeModel.mock.calls.at(-1) as unknown[])[1] as { onDeviceParams: { promptOptions: { responseConstraint: unknown } } };
    expect(JSON.stringify(params.onDeviceParams.promptOptions.responseConstraint)).toContain('"minItems":3,"maxItems":3');
  });

  it("checkCandidates treats a malformed answer as not a bill, for every reference", async () => {
    respond("not json");
    expect(await ai.checkCandidates({ items: [{ raw: "H.R. 2", snippet: "x" }] })).toEqual([{ isBill: false, jurisdiction: "unclear" }]);
  });

  it("checkCandidates sends nothing for an empty list", async () => {
    expect(await ai.checkCandidates({ items: [] })).toEqual([]);
    expect(generateContent).not.toHaveBeenCalled();
  });

  it("checkTitleFits settles every bill in two asks when both agree, showing the answers in rotated order", async () => {
    respond(JSON.stringify({ item1: "fits", item2: "does not fit" }));
    respond(JSON.stringify({ item1: "fits", item2: "does not fit" }));
    expect(
      await ai.checkTitleFits([
        { snippet: "border bill", officialTitle: "Secure the Border Act of 2023", officialSummary: "This bill funds border wall construction. ".repeat(30) },
        { snippet: "a bill on tips", officialTitle: "Lower Energy Costs Act" },
      ]),
    ).toEqual([
      { fit: "fits", votes: { agree: 2, asked: 2 } },
      { fit: "does not fit", votes: { agree: 2, asked: 2 } },
    ]);
    expect(generateContent).toHaveBeenCalledTimes(2);
    expect((await ledger.list()).map((r) => r.task).reverse()).toEqual([
      "Check the official titles fit (ask 1 of up to 3, answers rotated)",
      "Check the official titles fit (ask 2 of up to 3, answers rotated)",
    ]);
    const [first = "", second = ""] = generateContent.mock.calls.map((c) => String(c[0]));
    expect(first).toContain("ITEM 1");
    expect(first).toContain("OFFICIAL TITLE 1: Secure the Border Act of 2023");
    expect(first).toContain("OFFICIAL TITLE 2: Lower Energy Costs Act");
    expect(first.split("OFFICIAL SUMMARY (start)").length).toBe(2); // only item 1 has one
    expect(first).toContain("fits / does not fit / unsure");
    expect(second).toContain("does not fit / unsure / fits");
    expect(first.length).toBeLessThan(2600); // the summary is cut to 600 characters
  });

  it("checkTitleFits asks a third time only about the unsettled bill; majority wins, none is unsure", async () => {
    respond(JSON.stringify({ item1: "fits", item2: "fits", item3: "fits" }));
    respond(JSON.stringify({ item1: "fits", item2: "does not fit", item3: "unsure" }));
    respond(JSON.stringify({ item1: "unsure", item2: "fits" }));
    expect(await ai.checkTitleFits([{ snippet: "a", officialTitle: "Settled Act" }, { snippet: "b", officialTitle: "Split Act" }, { snippet: "c", officialTitle: "Majority Act" }])).toEqual([
      { fit: "fits", votes: { agree: 2, asked: 2 } },
      { fit: "unsure", votes: { agree: 1, asked: 3 } },
      { fit: "fits", votes: { agree: 2, asked: 3 } },
    ]);
    const third = String(generateContent.mock.calls[2]![0]);
    expect(third).toContain("OFFICIAL TITLE 1: Split Act");
    expect(third).toContain("OFFICIAL TITLE 2: Majority Act");
    expect(third).not.toContain("Settled Act");
  });

  it("checkTitleFits counts a malformed answer for nothing", async () => {
    respond(JSON.stringify({ item1: "fits" }));
    respond("not json");
    respond(JSON.stringify({ item1: "fits" }));
    expect(await ai.checkTitleFits([{ snippet: "x", officialTitle: "y" }])).toEqual([{ fit: "fits", votes: { agree: 2, asked: 3 } }]);
  });

  it("checkTitleFits sends nothing for an empty list", async () => {
    expect(await ai.checkTitleFits([])).toEqual([]);
    expect(generateContent).not.toHaveBeenCalled();
  });

  it("stops a vote when the on-device model goes away mid-vote", async () => {
    respond(JSON.stringify({ item1: "fits" }));
    generateContent.mockImplementationOnce(async () => {
      setLanguageModel("downloadable");
      return { response: { text: () => JSON.stringify({ item1: "fits" }), inferenceSource: "on_device" } };
    });
    await expect(ai.checkTitleFits([{ snippet: "x", officialTitle: "y" }])).resolves.toBeDefined();
    // The guard refuses before the SDK, so no answer is queued here (a queued answer would leak into the next test).
    await expect(ai.checkTitleFits([{ snippet: "x", officialTitle: "y" }])).rejects.toBeInstanceOf(ai.OnDeviceUnavailableError);
    expect(generateContent).toHaveBeenCalledTimes(2);
  });

  it("checkCandidates shows the model the article headline when there is one", async () => {
    respond(JSON.stringify({ kinds: ["Wisconsin bill"] }));
    await ai.checkCandidates({ items: [{ raw: "AB 722", snippet: "That bill, AB 722, would regulate data centers." }], headline: "Assembly passes GOP bill to regulate data centers in Wisconsin" });
    expect(String(generateContent.mock.calls[0]![0])).toContain("HEADLINE: Assembly passes GOP bill to regulate data centers in Wisconsin");
  });

  it("throws and records a cloud row if the SDK reports the call ran in the cloud", async () => {
    respond(JSON.stringify({ kinds: ["US bill"] }), "in_cloud");
    await expect(ai.checkCandidates({ items: [{ raw: "H.R. 2", snippet: "x" }] })).rejects.toThrow(/cloud/);
    const [row] = await ledger.list();
    expect(row).toMatchObject({ where: "cloud", door: "private" });
    expect((await ledger.totals()).articleTextSent).toBe(1);
  });

  it("creates only ONLY_ON_DEVICE model instances", () => {
    const modes = getGenerativeModel.mock.calls.map((call) => (call as unknown[])[1] as { mode: string });
    expect(modes.length).toBeGreaterThan(0);
    expect(modes.every((m) => m.mode === "only_on_device")).toBe(true);
  });

  it("has no cloud path in its source", () => {
    const source = readFileSync(join(import.meta.dirname, "../src/private.ts"), "utf8");
    expect(source).not.toMatch(/ONLY_IN_CLOUD|PREFER_|inCloudParams/);
  });
});

describe("public door", () => {
  it("summarizes an official summary on the device", async () => {
    respond("Caps insulin costs for people with private insurance.");
    expect(await ai.summarizeOfficial({ text: "Official summary text.", length: "card" })).toEqual({
      text: "Caps insulin costs for people with private insurance.",
      where: "on-device",
    });
    const [row] = await ledger.list();
    expect(row).toMatchObject({ where: "on-device", door: "public" });
  });

  it("gives each summary its own model, so two cards summarizing at once cannot destroy each other's session", async () => {
    respond("One.");
    respond("Two.");
    const before = getGenerativeModel.mock.calls.length;
    await Promise.all([ai.summarizeOfficial({ text: "a", length: "card" }), ai.summarizeOfficial({ text: "b", length: "card" })]);
    expect(getGenerativeModel.mock.calls.length - before).toBe(2);
  });

  type ModelOpts = { onDeviceParams: { createOptions: { expectedInputs: { languages: string[] }[]; expectedOutputs: { languages: string[] }[] } } };
  const lastOpts = () => (getGenerativeModel.mock.calls.at(-1) as unknown as [unknown, ModelOpts])[1];

  it("asks the device for a Spanish summary when the article is Spanish", async () => {
    respond("Limita el costo de la insulina.");
    expect(await ai.summarizeOfficial({ text: "Official summary text.", length: "card", language: "es" })).toEqual({ text: "Limita el costo de la insulina.", where: "on-device" });
    expect(lastOpts().onDeviceParams.createOptions.expectedOutputs[0]!.languages).toEqual(["es"]);
    expect(lastOpts().onDeviceParams.createOptions.expectedInputs[0]!.languages).toEqual(["en"]);
    expect(String(generateContent.mock.calls.at(-1)![0])).toContain("Write the answer in Spanish.");
  });

  it("keeps English with no extra sentence by default", async () => {
    respond("Caps insulin costs.");
    await ai.summarizeOfficial({ text: "Official summary text.", length: "card" });
    expect(lastOpts().onDeviceParams.createOptions.expectedOutputs[0]!.languages).toEqual(["en"]);
    expect(String(generateContent.mock.calls.at(-1)![0])).not.toContain("Write the answer in");
  });

  it("falls back to English when the device cannot write the language", async () => {
    generateContent.mockRejectedValueOnce(new DOMException("Unsupported output language", "NotSupportedError"));
    respond("Caps insulin costs.");
    expect(await ai.summarizeOfficial({ text: "Official summary text.", length: "card", language: "ja" })).toEqual({ text: "Caps insulin costs.", where: "on-device" });
    expect(lastOpts().onDeviceParams.createOptions.expectedOutputs[0]!.languages).toEqual(["en"]);
    expect(String(generateContent.mock.calls.at(-1)![0])).not.toContain("Write the answer in");
  });

  it("hybrid summary stays English", async () => {
    respond("Caps insulin costs.", "on_device");
    await ai.summarizeOfficialHybrid({ text: "Short official summary.", length: "card", label: "H.R. 5" });
    expect(lastOpts().onDeviceParams.createOptions.expectedOutputs[0]!.languages).toEqual(["en"]);
    expect(String(generateContent.mock.calls.at(-1)![0])).not.toContain("Write the answer in");
  });

  it("throws TooLongError above the cutoff without calling the SDK", async () => {
    await expect(ai.summarizeOfficial({ text: "x".repeat(24_001), length: "page" })).rejects.toBeInstanceOf(ai.TooLongError);
    expect(generateContent).not.toHaveBeenCalled();
  });

  it("refuses without the on-device model", async () => {
    setLanguageModel(undefined);
    await expect(ai.summarizeOfficial({ text: "short", length: "card" })).rejects.toBeInstanceOf(ai.OnDeviceUnavailableError);
    expect(generateContent).not.toHaveBeenCalled();
  });

  it("hybrid: under the cutoff uses PREFER_ON_DEVICE with the cloud model from config, and reports the device", async () => {
    respond("Caps insulin costs.", "on_device");
    expect(await ai.summarizeOfficialHybrid({ text: "Short official summary.", length: "card", label: "H.R. 5" })).toEqual({ text: "Caps insulin costs.", where: "on-device" });
    const opts = (getGenerativeModel.mock.calls.at(-1) as unknown as [unknown, { mode: string; inCloudParams: { model: string } }])[1];
    expect(opts.mode).toBe("prefer_on_device");
    expect(opts.inCloudParams.model).toBe("gemini-3.5-flash-lite");
    expect((await ledger.list())[0]).toMatchObject({ where: "on-device", door: "public", sent: "Nothing" });
  });

  it("hybrid: over the cutoff uses ONLY_IN_CLOUD and logs exactly what was sent", async () => {
    respond("Cuts taxes and changes Medicaid.", "in_cloud");
    expect(await ai.summarizeOfficialHybrid({ text: "x".repeat(168_690), length: "card", label: "H.R. 1" })).toEqual({ text: "Cuts taxes and changes Medicaid.", where: "cloud" });
    expect((getGenerativeModel.mock.calls.at(-1) as unknown as [unknown, { mode: string }])[1].mode).toBe("only_in_cloud");
    expect((await ledger.list())[0]).toMatchObject({ where: "cloud", door: "public", sent: "Public official summary of H.R. 1 (168690 characters)" });
  });

  it("hybrid: the badge follows the SDK's report, and cloud input is capped at 200,000 characters", async () => {
    respond("Summary.", "in_cloud");
    expect((await ai.summarizeOfficialHybrid({ text: "short", length: "page", label: "S. 2" })).where).toBe("cloud");
    respond("Summary.", "in_cloud");
    await ai.summarizeOfficialHybrid({ text: "y".repeat(250_000), length: "page", label: "S. 3" });
    expect(String(generateContent.mock.calls.at(-1)![0])).not.toContain("y".repeat(200_001));
  });

  it("hybrid: a refused cloud request still writes a ledger row saying what left the device", async () => {
    generateContent.mockRejectedValueOnce(new Error("[429] prepayment credits are depleted"));
    await expect(ai.summarizeOfficialHybrid({ text: "x".repeat(30_000), length: "page", label: "H.R. 1" })).rejects.toThrow();
    expect((await ledger.list())[0]).toMatchObject({
      where: "cloud",
      door: "public",
      sent: "Public official summary of H.R. 1 (30000 characters). The cloud model returned an error; no summary came back.",
    });
  });

  it("cloudReason says when the device path cannot do it", () => {
    expect(ai.cloudReason({ textLength: 30_000, modelStatus: "available" })).toBe("too-long");
    expect(ai.cloudReason({ textLength: 500, modelStatus: "unavailable" })).toBe("no-model");
    expect(ai.cloudReason({ textLength: 500, modelStatus: "downloadable" })).toBe("no-model");
    expect(ai.cloudReason({ textLength: 500, modelStatus: "available" })).toBeNull();
  });
});

describe("stories with no bill number (private door)", () => {
  it("findIssues returns clean search topics, the jurisdiction and named lawmakers, on device", async () => {
    respond(JSON.stringify({
      topics: ["artificial intelligence", "financial risk", "AI: \"regulators\"", "artificial intelligence", "a", "x".repeat(60), "markets", "banks"],
      jurisdiction: "US",
      lawmakers: ["Rep. Bill Foster", "", 7, "Maxine Waters", "Sean Casten", "Sam Liccardo"],
    }));
    const r = await ai.findIssues({ headline: "Foster bill would bolster tech use to monitor AI financial risks", text: "Story text. ".repeat(2000) });
    expect(r).toEqual({
      topics: ["artificial intelligence", "financial risk", "AI regulators", "markets"],
      jurisdiction: "US",
      // Names only: code finds chamber and state in the member list. At most three are kept.
      lawmakers: [{ name: "Rep. Bill Foster" }, { name: "Maxine Waters" }, { name: "Sean Casten" }],
    });
    const prompt = String(generateContent.mock.calls[0]![0]);
    expect(prompt).toContain("HEADLINE: Foster bill would bolster tech use to monitor AI financial risks");
    expect(prompt.length).toBeLessThan(7500);
    expect((await ledger.list())[0]).toMatchObject({ where: "on-device", door: "private" });
  });

  it("findIssues survives a malformed answer", async () => {
    respond("nope");
    expect(await ai.findIssues({ headline: "h", text: "t" })).toEqual({ topics: [], jurisdiction: "unclear", lawmakers: [] });
  });

  it("judgeRelatedMany judges every bill in one question per ask, two asks when all agree", async () => {
    respond(JSON.stringify({ bill1: "same policy", bill2: "different" }));
    respond(JSON.stringify({ bill1: "same policy", bill2: "different" }));
    expect(await ai.judgeRelatedMany({ headline: "Foster bill on AI financial risks", text: "story text", titles: ["AI Financial Risk Act", "Crypto ATM Fraud Act"] })).toEqual([
      { judgment: "same policy", votes: { agree: 2, asked: 2 } },
      { judgment: "different", votes: { agree: 2, asked: 2 } },
    ]);
    expect(generateContent).toHaveBeenCalledTimes(2);
    const prompt = String(generateContent.mock.calls[0]![0]);
    expect(prompt).toContain("BILL 1: AI Financial Risk Act\nBILL 2: Crypto ATM Fraud Act");
    expect(prompt.split("story text").length).toBe(2); // the story appears once
    expect((await ledger.list())[0]).toMatchObject({ where: "on-device", door: "private" });
  });

  it("judgeRelatedMany asks a third time only about bills whose first two answers differ", async () => {
    respond(JSON.stringify({ bill1: "same policy", bill2: "same policy" }));
    respond(JSON.stringify({ bill1: "same policy", bill2: "different" }));
    respond(JSON.stringify({ bill1: "same broad area only" }));
    expect(await ai.judgeRelatedMany({ headline: "h", text: "t", titles: ["Settled Act", "Disputed Act"] })).toEqual([
      { judgment: "same policy", votes: { agree: 2, asked: 2 } },
      { judgment: "different", votes: { agree: 1, asked: 3 } }, // no majority: a miss, never a wrong card
    ]);
    const third = String(generateContent.mock.calls[2]![0]);
    expect(third).toContain("BILL 1: Disputed Act");
    expect(third).not.toContain("Settled Act");
  });

  it("judgeRelatedMany takes the majority of three, and a malformed answer counts for nothing", async () => {
    respond(JSON.stringify({ bill1: "same broad area only" }));
    respond("not json");
    respond(JSON.stringify({ bill1: "same broad area only" }));
    expect(await ai.judgeRelatedMany({ headline: "h", text: "t", titles: ["One Act"] })).toEqual([{ judgment: "same broad area only", votes: { agree: 2, asked: 3 } }]);
  });

  it("judgeRelatedMany sends nothing for an empty list", async () => {
    expect(await ai.judgeRelatedMany({ headline: "h", text: "t", titles: [] })).toEqual([]);
    expect(generateContent).not.toHaveBeenCalled();
  });
});

