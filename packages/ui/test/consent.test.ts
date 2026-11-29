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
    expect(decideSummary({ reason, consent, mode: "device-first" })).toBe(expected);
  });
  it.each(["ask", "always", "never"] as const)("device-only never goes to the cloud or asks (consent %s)", (consent) => {
    expect(decideSummary({ reason: "too-long", consent, mode: "device-only" })).toBe("none");
    expect(decideSummary({ reason: "no-model", consent, mode: "device-only" })).toBe("none");
    expect(decideSummary({ reason: null, consent, mode: "device-only" })).toBe("device");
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
