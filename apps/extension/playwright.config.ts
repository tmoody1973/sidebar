import { defineConfig } from "@playwright/test";

// Headless Chromium with the BUILT extension (dist/) loaded in a persistent context (e2e/fixtures.ts).
// Pages are served from e2e/pages by route interception: no network, nothing leaves the computer.
export default defineConfig({
  testDir: "e2e",
  testMatch: "**/*.spec.ts",
  workers: 1,
  timeout: 60_000,
  projects: [{ name: "chromium", use: { browserName: "chromium" } }],
});
