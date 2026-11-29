import { describe, expect, it } from "vitest";
import { timed } from "../src/timing";

const measures = (name: string) => performance.getEntriesByName(name, "measure");

describe("timed", () => {
  it("returns the step's value and records one measure with its duration", async () => {
    const value = await timed("t-ok", () => new Promise((r) => setTimeout(() => r(7), 20)));
    expect(value).toBe(7);
    expect(measures("t-ok")).toHaveLength(1);
    expect(measures("t-ok")[0]!.duration).toBeGreaterThanOrEqual(15);
  });

  it("still records the measure when the step fails, and rethrows", async () => {
    await expect(timed("t-fail", () => Promise.reject(new Error("boom")))).rejects.toThrow("boom");
    expect(measures("t-fail")).toHaveLength(1);
  });
});
