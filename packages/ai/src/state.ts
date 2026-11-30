import type { Ledger } from "@sidebar/core";
import type { AI } from "firebase/ai";
import type { AiConfig } from "./config";

export interface AiState {
  ai: AI;
  ledger: Ledger;
  config: AiConfig;
  /** Whether the reader's AI mode allows the cloud now. Absent means no (fail closed). */
  cloudAllowed?: () => Promise<boolean>;
}

// ponytail: one module-level instance; the extension and web app each initialise once at startup.
let state: AiState | null = null;

export function setState(next: AiState): void {
  state = next;
}

export function getState(): AiState {
  if (!state) throw new Error("AI module used before initAi()");
  return state;
}
