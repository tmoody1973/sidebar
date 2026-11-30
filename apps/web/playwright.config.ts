import { defineConfig } from "@playwright/test";

const URL = "http://localhost:4173";

// Headless Chromium against the web app wired to fake services (no network, no Firebase).
export default defineConfig({
  testDir: "e2e",
  testMatch: "**/*.spec.ts",
  webServer: {
    command: "pnpm exec vite --config vite.e2e.config.ts --port 4173 --strictPort",
    url: URL,
    reuseExistingServer: !process.env.CI,
  },
  use: { baseURL: URL },
  projects: [
    { name: "desktop", use: { browserName: "chromium", viewport: { width: 1360, height: 900 } } },
    { name: "phone", use: { browserName: "chromium", viewport: { width: 375, height: 812 } } },
  ],
});
