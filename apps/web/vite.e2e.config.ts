import { fileURLToPath } from "node:url";
import { defineConfig, mergeConfig } from "vite";
import base from "./vite.config";

// The web app with ./services replaced by the fake fixture, for Playwright and for screenshots. Never deployed.
export default mergeConfig(
  base,
  defineConfig({
    resolve: { alias: [{ find: /^\.\/services$/, replacement: fileURLToPath(new URL("./e2e/fakeServices.ts", import.meta.url)) }] },
  }),
);
