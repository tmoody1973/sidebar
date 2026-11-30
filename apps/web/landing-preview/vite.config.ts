// Standalone preview of the landing page, not part of the website build or its routes.
// Build:   pnpm -F web exec vite build --config landing-preview/vite.config.ts
// Serve:   pnpm -F web exec vite --config landing-preview/vite.config.ts
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { defineConfig } from "vite";

export default defineConfig({
  root: import.meta.dirname,
  plugins: [react(), tailwindcss()],
  build: { outDir: "dist", emptyOutDir: true },
});
