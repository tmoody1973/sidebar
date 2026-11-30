import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

const pub = resolve(__dirname, "../public");
const manifest = JSON.parse(readFileSync(resolve(pub, "manifest.json"), "utf8"));

describe("manifest icons", () => {
  it("declares the four icon sizes and the files exist", () => {
    expect(Object.keys(manifest.icons)).toEqual(["16", "32", "48", "128"]);
    for (const path of Object.values(manifest.icons) as string[]) expect(existsSync(resolve(pub, path))).toBe(true);
  });
  it("gives the toolbar button a title and the 16 and 32 icons", () => {
    expect(manifest.action.default_title).toBe("Open Sidebar");
    expect(Object.keys(manifest.action.default_icon)).toEqual(["16", "32"]);
    for (const path of Object.values(manifest.action.default_icon) as string[]) expect(existsSync(resolve(pub, path))).toBe(true);
  });
});
