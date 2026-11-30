// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { chromeStorageAiMode, localStorageAiMode } from "../src/aiMode";

afterEach(() => localStorage.clear());

describe("localStorageAiMode", () => {
  it("defaults to device-first and remembers a choice", async () => {
    const store = localStorageAiMode();
    expect(await store.get()).toBe("device-first");
    await store.set("device-only");
    expect(localStorage.getItem("aiMode")).toBe("device-only");
    expect(await localStorageAiMode().get()).toBe("device-only");
  });
  it("fails closed: a stored value it does not know reads as device-only", async () => {
    localStorage.setItem("aiMode", "cloud-please");
    expect(await localStorageAiMode().get()).toBe("device-only");
  });
});

describe("chromeStorageAiMode", () => {
  const stub = (data: Record<string, unknown>) => {
    const set = vi.fn(async (o: Record<string, unknown>) => void Object.assign(data, o));
    vi.stubGlobal("chrome", { storage: { local: { get: async (k: string) => ({ [k]: data[k] }), set } } });
    return set;
  };
  afterEach(() => vi.unstubAllGlobals());

  it("defaults to device-first when nothing is stored", async () => {
    stub({});
    expect(await chromeStorageAiMode().get()).toBe("device-first");
  });
  it("round trips", async () => {
    const set = stub({});
    await chromeStorageAiMode().set("device-only");
    expect(set).toHaveBeenCalledWith({ aiMode: "device-only" });
    expect(await chromeStorageAiMode().get()).toBe("device-only");
  });
  it("reads an unknown stored value as device-only", async () => {
    stub({ aiMode: "cloud-please" });
    expect(await chromeStorageAiMode().get()).toBe("device-only");
  });
});
