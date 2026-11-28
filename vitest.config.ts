import { defineConfig } from "vitest/config";

// One root config for the whole monorepo. Files that need a DOM opt in with
// a `// @vitest-environment jsdom` comment.
export default defineConfig({
  test: {
    include: ["{packages,apps,functions}/**/test/**/*.test.{ts,tsx}"],
    exclude: ["**/node_modules/**", "**/dist/**", "**/lib/**"],
  },
});
