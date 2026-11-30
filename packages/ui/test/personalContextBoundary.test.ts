import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative, sep } from "node:path";
import { describe, expect, it } from "vitest";

// Rule 2 (CLAUDE.md): the reader's personal context is private text. It lives in the device settings store and the two
// pages that edit it, and nowhere else: not Firestore, not a ledger row, not packages/ai (until the private module reads it).
const ROOT = join(import.meta.dirname, "..", "..", "..");
const KEY = "personalContext";
const ALLOWED = [`packages${sep}ui${sep}src${sep}settings${sep}`, `packages${sep}ui${sep}src${sep}onboarding${sep}`, `packages${sep}ui${sep}src${sep}index.ts`];

function sources(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    if (["node_modules", "dist", "lib", "test", "e2e"].includes(name)) return [];
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return sources(path);
    return /\.(ts|tsx)$/.test(name) ? [path] : [];
  });
}

describe("personal context stays where it belongs", () => {
  const files = ["packages", "apps", "functions"].flatMap((d) => sources(join(ROOT, d)));
  const mentioning = files.filter((f) => readFileSync(f, "utf8").includes(KEY)).map((f) => relative(ROOT, f));

  it("is named only in the settings and onboarding code", () => {
    const outside = mentioning.filter((f) => !ALLOWED.some((a) => f.startsWith(a)));
    expect(outside).toEqual([]);
  });
  it("is found there at all (the scan reads the right folders)", () => {
    expect(files.length).toBeGreaterThan(50);
    expect(mentioning).toContain(`packages${sep}ui${sep}src${sep}settings${sep}store.ts`);
  });
  it("is never logged or put in a ledger row", () => {
    for (const f of mentioning) {
      const text = readFileSync(join(ROOT, f), "utf8");
      expect(text, f).not.toMatch(/console\.\w+\([^)]*personalContext/);
      expect(text, f).not.toMatch(/ledger\.append\([^)]*personalContext/);
    }
  });
});
