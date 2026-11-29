import { defineConfig } from "vitest/config";

// Run only under the Firestore emulator: pnpm test:rules
export default defineConfig({ test: { include: ["rules-test/**/*.test.ts"], testTimeout: 20_000 } });
