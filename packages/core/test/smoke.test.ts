import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const fixtures = join(import.meta.dirname, "fixtures");

describe("scaffold", () => {
  it("runs tests", () => {
    expect(1 + 1).toBe(2);
  });

  it.each(readdirSync(fixtures).filter((f) => f.endsWith(".json")))("fixture %s parses as JSON", (file) => {
    expect(() => JSON.parse(readFileSync(join(fixtures, file), "utf8"))).not.toThrow();
  });
});
