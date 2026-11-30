import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { defineConfig } from "vite";

// Extension pages are plain HTML entries. The service worker is bundled
// separately with esbuild (see package.json) because it is not a page.
export default defineConfig({
  plugins: [react(), tailwindcss()],
  base: "./",
  build: {
    outDir: "dist",
    emptyOutDir: true,
    rollupOptions: { input: { sidepanel: "sidepanel.html", docket: "docket.html", bill: "bill.html", ledger: "ledger.html", watches: "watches.html", settings: "settings.html", onboarding: "onboarding.html" } },
  },
});
