import { describe, expect, it } from "vitest";
import { entryPath, matchRoute } from "../src/routes";

describe("matchRoute", () => {
  it("maps each page", () => {
    expect(matchRoute("/")).toEqual({ name: "landing" });
    expect(matchRoute("/docket")).toEqual({ name: "docket" });
    expect(matchRoute("/docket/")).toEqual({ name: "docket" });
    expect(matchRoute("/ledger")).toEqual({ name: "ledger" });
    expect(matchRoute("/ledger/")).toEqual({ name: "ledger" });
    expect(matchRoute("/watches")).toEqual({ name: "watches" });
    expect(matchRoute("/settings")).toEqual({ name: "settings" });
  });
  it("maps /setup to the onboarding page", () => {
    expect(matchRoute("/setup")).toEqual({ name: "setup" });
    expect(matchRoute("/setup/")).toEqual({ name: "setup" });
  });
  it("reads a bill id", () => {
    expect(matchRoute("/bill/us-119-hr-1")).toEqual({ name: "bill", billId: "us-119-hr-1" });
    expect(matchRoute("/bill/us-119-hr-1/")).toEqual({ name: "bill", billId: "us-119-hr-1" });
  });
  it("sends anything else to not-found", () => {
    expect(matchRoute("/bill/US 1")).toEqual({ name: "not-found" });
    expect(matchRoute("/nope")).toEqual({ name: "not-found" });
    expect(matchRoute("/bill/")).toEqual({ name: "not-found" });
  });
});

describe("entryPath", () => {
  it("sends an extension pass at the root to the docket, and leaves everything else alone", () => {
    expect(entryPath("/", "#pass=abc.def")).toBe("/docket");
    expect(entryPath("/", "")).toBe("/");
    expect(entryPath("/ledger", "#pass=abc")).toBe("/ledger");
  });
});
