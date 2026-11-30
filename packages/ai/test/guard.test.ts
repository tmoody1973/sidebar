import { beforeEach, describe, expect, it, vi } from "vitest";
import { createLedger, memoryStore } from "@sidebar/core";
import { firebaseAiMock, generateContent, initializeDeviceModel, setLanguageModel } from "./fakes";

vi.mock("firebase/ai", () => firebaseAiMock);

const { assertOnDeviceReady, getModelStatus, initAi, prepareModel, OnDeviceUnavailableError, checkCandidates } = await import("../src/index");

beforeEach(() => {
  vi.clearAllMocks();
  initAi({ app: {} as never, ledger: createLedger(memoryStore()), cloudAllowed: async () => false });
});

describe("guard", () => {
  it("reports no-interface when LanguageModel is missing", async () => {
    setLanguageModel(undefined);
    expect(await getModelStatus()).toBe("no-interface");
  });

  it("refuses when LanguageModel is missing and never calls the SDK", async () => {
    setLanguageModel(undefined);
    await expect(assertOnDeviceReady()).rejects.toMatchObject({ status: "no-interface" });
    await expect(checkCandidates({ items: [{ raw: "H.R. 2", snippet: "H.R. 2 passed." }] })).rejects.toBeInstanceOf(OnDeviceUnavailableError);
    expect(generateContent).not.toHaveBeenCalled();
  });

  it("refuses while downloading", async () => {
    setLanguageModel("downloading");
    await expect(checkCandidates({ items: [{ raw: "H.R. 2", snippet: "H.R. 2 passed." }] })).rejects.toMatchObject({ status: "downloading" });
    expect(generateContent).not.toHaveBeenCalled();
  });

  it("resolves when available", async () => {
    setLanguageModel("available");
    await expect(assertOnDeviceReady()).resolves.toBeUndefined();
  });

  it("prepares the model when downloadable, passing progress through", async () => {
    setLanguageModel("downloadable");
    const onProgress = vi.fn();
    await prepareModel(onProgress);
    expect(initializeDeviceModel).toHaveBeenCalledWith(onProgress);
  });

  it("will not prepare when the device cannot run the model", async () => {
    setLanguageModel("unavailable");
    await expect(prepareModel(vi.fn())).rejects.toMatchObject({ status: "unavailable" });
    expect(initializeDeviceModel).not.toHaveBeenCalled();
  });
});

describe("warmUp", () => {
  it("opens one session with no prompt when the model is available", async () => {
    const create = vi.fn(async () => ({ destroy: vi.fn() }));
    (globalThis as Record<string, unknown>).LanguageModel = { availability: vi.fn(async () => "available"), create };
    const { warmUp } = await import("../src/index");
    expect(await warmUp()).toBe(true);
    expect(await warmUp()).toBe(true);
    expect(create).toHaveBeenCalledTimes(1);
    expect(generateContent).not.toHaveBeenCalled();
  });

  it("does nothing when the model is not ready", async () => {
    const create = vi.fn();
    (globalThis as Record<string, unknown>).LanguageModel = { availability: vi.fn(async () => "downloadable"), create };
    const { warmUp } = await import("../src/index");
    expect(await warmUp()).toBe(false);
    expect(create).not.toHaveBeenCalled();
  });
});
