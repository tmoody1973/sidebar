import { describe, expect, it } from "vitest";
import { matchRoute } from "../src/routes";

describe("matchRoute", () => {
  it("maps each page", () => {
    expect(matchRoute("/")).toEqual({ name: "docket" });
    expect(matchRoute("/ledger")).toEqual({ name: "ledger" });
    expect(matchRoute("/ledger/")).toEqual({ name: "ledger" });
    expect(matchRoute("/watches")).toEqual({ name: "watches" });
    expect(matchRoute("/settings")).toEqual({ name: "settings" });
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
