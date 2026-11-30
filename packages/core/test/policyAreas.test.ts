import { describe, expect, it } from "vitest";
import { KNOWN_POLICY_AREAS, POLICY_AREAS } from "../src";

describe("policy areas", () => {
  it("offers exactly the 32 official Congress.gov policy areas, each once", () => {
    expect(POLICY_AREAS).toHaveLength(32);
    expect(new Set(POLICY_AREAS).size).toBe(32);
  });
  it("knows Private Legislation but never offers it", () => {
    expect(POLICY_AREAS).not.toContain("Private Legislation");
    expect(KNOWN_POLICY_AREAS).toContain("Private Legislation");
    expect(KNOWN_POLICY_AREAS).toHaveLength(33);
  });
});
