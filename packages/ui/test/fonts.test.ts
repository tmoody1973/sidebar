import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const css = readFileSync(new URL("../src/styles.css", import.meta.url), "utf8");

describe("styles.css fonts", () => {
  it("bundles Inter 400/500/600 and Space Grotesk 500/600 and names no remote font host", () => {
    for (const f of [
      "@fontsource/inter/400.css",
      "@fontsource/inter/500.css",
      "@fontsource/inter/600.css",
      "@fontsource/space-grotesk/500.css",
      "@fontsource/space-grotesk/600.css",
    ]) {
      expect(css).toContain(`@import "${f}"`);
    }
    expect(css).not.toContain("fonts.googleapis.com");
    expect(css).not.toContain("fonts.gstatic.com");
    expect(css).toMatch(/--font-display:/);
    expect(css).toMatch(/--font-sans:\s*"?Inter/);
  });

  it("sets the body font, which beats Chrome's extension-page default", () => {
    expect(css).toMatch(/body\s*\{[^}]*font-family:\s*var\(--font-sans\)/);
  });

  it("sets HeroUI's accent to the mockups' blue inside @layer theme", () => {
    const layer = /@layer theme\s*\{[\s\S]*?:root\s*\{([^}]*)\}/.exec(css)?.[1] ?? "";
    expect(layer).toMatch(/--accent:\s*#1F4FD8/i);
    expect(layer).toMatch(/--accent-foreground:\s*#FFFFFF/i);
  });
});
