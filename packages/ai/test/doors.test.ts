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
  it("checkCandidate returns the parsed check and logs an on-device row", async () => {
    respond(JSON.stringify({ isBill: true, jurisdiction: "US", congressOrSession: 118 }));
    const check = await ai.checkCandidate({ raw: "H.R. 2", snippet: "In 2023 the House passed H.R. 2.", dateline: "May 11, 2023" });
    expect(check).toEqual({ isBill: true, jurisdiction: "US", congressOrSession: 118 });
    const [row] = await ledger.list();
    expect(row).toMatchObject({ where: "on-device", door: "private", sent: "Nothing" });
    expect(String(generateContent.mock.calls[0]![0])).toContain("In 2023 the House passed H.R. 2.");
  });

  it("treats a malformed answer as not a bill", async () => {
    respond("not json");
    expect(await ai.checkCandidate({ raw: "H.R. 2", snippet: "x" })).toEqual({ isBill: false, jurisdiction: "unclear", congressOrSession: null });
  });

  it("checkTitleFit settles in two calls when both agree, showing the answers in rotated order", async () => {
    respond(JSON.stringify({ fit: "fits" }));
    respond(JSON.stringify({ fit: "fits" }));
    expect(await ai.checkTitleFit({ snippet: "border bill", officialTitle: "Secure the Border Act of 2023" })).toBe("fits");
    expect(generateContent).toHaveBeenCalledTimes(2);
    const [first, second] = generateContent.mock.calls.map((c) => String(c[0]));
    expect(first).toContain("fits / does not fit / unsure");
    expect(second).toContain("does not fit / unsure / fits");
  });

  it("checkTitleFit asks a third time on a split and takes the majority", async () => {
    respond(JSON.stringify({ fit: "fits" }));
    respond(JSON.stringify({ fit: "unsure" }));
    respond(JSON.stringify({ fit: "fits" }));
    expect(await ai.checkTitleFit({ snippet: "x", officialTitle: "y" })).toBe("fits");
    expect(generateContent).toHaveBeenCalledTimes(3);
  });

  it("checkTitleFit treats no majority, or a malformed answer, as unsure", async () => {
    respond(JSON.stringify({ fit: "fits" }));
    respond(JSON.stringify({ fit: "does not fit" }));
    respond(JSON.stringify({ fit: "maybe" }));
    expect(await ai.checkTitleFit({ snippet: "x", officialTitle: "y" })).toBe("unsure");
  });

  it("checkCandidate shows the model the article headline when there is one", async () => {
    respond(JSON.stringify({ isBill: true, jurisdiction: "Wisconsin" }));
    await ai.checkCandidate({ raw: "AB 722", snippet: "That bill, AB 722, would regulate data centers.", headline: "Assembly passes GOP bill to regulate data centers in Wisconsin" });
    expect(String(generateContent.mock.calls[0]![0])).toContain("HEADLINE: Assembly passes GOP bill to regulate data centers in Wisconsin");
  });

  it("checkTitleFit shows the model the start of the official summary when there is one", async () => {
    respond(JSON.stringify({ fit: "fits" }));
    respond(JSON.stringify({ fit: "fits" }));
    await ai.checkTitleFit({ snippet: "a bill (S 1837) on deepfakes", officialTitle: "DEFIANCE Act of 2025", officialSummary: "This bill expands civil remedies for deepfakes. ".repeat(40) });
    const prompt = String(generateContent.mock.calls[0]![0]);
    expect(prompt).toContain("OFFICIAL SUMMARY (start): This bill expands civil remedies for deepfakes.");
    expect(prompt.length).toBeLessThan(2000);
  });

  it("throws and records a cloud row if the SDK reports the call ran in the cloud", async () => {
    respond(JSON.stringify({ isBill: true, jurisdiction: "US", congressOrSession: null }), "in_cloud");
    await expect(ai.checkCandidate({ raw: "H.R. 2", snippet: "x" })).rejects.toThrow(/cloud/);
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

  it("throws TooLongError above the cutoff without calling the SDK", async () => {
    await expect(ai.summarizeOfficial({ text: "x".repeat(24_001), length: "page" })).rejects.toBeInstanceOf(ai.TooLongError);
    expect(generateContent).not.toHaveBeenCalled();
  });

  it("refuses without the on-device model", async () => {
    setLanguageModel(undefined);
    await expect(ai.summarizeOfficial({ text: "short", length: "card" })).rejects.toBeInstanceOf(ai.OnDeviceUnavailableError);
    expect(generateContent).not.toHaveBeenCalled();
  });
});

describe("stories with no bill number (private door)", () => {
  it("findIssues returns clean search topics, the jurisdiction and named lawmakers, on device", async () => {
    respond(JSON.stringify({
      topics: ["artificial intelligence", "financial risk", "AI: \"regulators\"", "artificial intelligence", "a", "x".repeat(60), "markets", "banks"],
      jurisdiction: "US",
      lawmakers: [{ name: "Rep. Bill Foster", chamber: "House", state: "IL" }, { name: "", chamber: "unknown" }],
    }));
    const r = await ai.findIssues({ headline: "Foster bill would bolster tech use to monitor AI financial risks", text: "Story text. ".repeat(2000) });
    expect(r).toEqual({
      topics: ["artificial intelligence", "financial risk", "AI regulators", "markets"],
      jurisdiction: "US",
      lawmakers: [{ name: "Rep. Bill Foster", chamber: "House", state: "IL" }],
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

  it("judgeRelated votes on device and keeps only a majority answer", async () => {
    respond(JSON.stringify({ answer: "same broad area only" }));
    respond(JSON.stringify({ answer: "same broad area only" }));
    expect(await ai.judgeRelated({ headline: "Foster bill on AI financial risks", text: "story", title: "Strengthening Oversight for the Financial Sector Act of 2026" })).toBe("same broad area only");
    expect(String(generateContent.mock.calls[0]![0])).toContain("BILL TITLE: Strengthening Oversight for the Financial Sector Act of 2026");
    expect((await ledger.list())[0]).toMatchObject({ where: "on-device", door: "private" });
    respond(JSON.stringify({ answer: "same policy" }));
    respond(JSON.stringify({ answer: "different" }));
    respond(JSON.stringify({ answer: "same broad area only" }));
    expect(await ai.judgeRelated({ headline: "h", text: "t", title: "x" })).toBe("different");
  });
});

