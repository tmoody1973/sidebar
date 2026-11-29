// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest";
import { decideSummary, localStorageConsent, type CloudConsent } from "../src/consent";

afterEach(() => localStorage.clear());

describe("decideSummary", () => {
  const cases: [null | "too-long" | "no-model", CloudConsent, string][] = [
    [null, "ask", "device"], [null, "always", "device"], [null, "never", "device"],
    ["too-long", "ask", "ask"], ["too-long", "always", "cloud"], ["too-long", "never", "none"],
    ["no-model", "ask", "ask"], ["no-model", "always", "cloud"], ["no-model", "never", "none"],
  ];
  it.each(cases)("reason %s with consent %s -> %s", (reason, consent, expected) => {
    expect(decideSummary({ reason, consent })).toBe(expected);
  });
});

describe("localStorageConsent", () => {
  it("defaults to ask and remembers a choice", async () => {
    const store = localStorageConsent();
    expect(await store.get()).toBe("ask");
    await store.set("always");
    expect(await localStorageConsent().get()).toBe("always");
  });
  it("treats a stored value it does not know as ask", async () => {
    localStorage.setItem("cloudConsent", "maybe");
    expect(await localStorageConsent().get()).toBe("ask");
  });
});
