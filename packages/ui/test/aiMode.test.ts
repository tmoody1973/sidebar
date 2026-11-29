// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest";
import { localStorageAiMode } from "../src/aiMode";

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
