import type { AiMode } from "../aiMode";
import type { SetupStatus } from "./useModelSetup";

// Plain-English wording for each state of the on-device model, shared by Settings and Onboarding.
// KEPT items come from the panel's no-model screens; the rest is NEW WORDING (plan 2A, "Four states").
export interface ModelCopy {
  /** A bold first line for states that need a headline. */
  title: string | null;
  line: string;
  /** What the cloud means for this reader right now (only where the model is not usable). Null when not relevant. */
  cloudLine: string | null;
}

export const NEEDS = "It needs 22 GB of free disk space, and a graphics card with more than 4 GB of memory or 16 GB of RAM and 4 CPU cores.";
export const CLOUD_ASKS = "Sidebar can still read an article in the cloud. It asks you every time.";
export const ON_DEVICE_ONLY_LINE = "Sidebar is set to On-device only, so it will not use the cloud.";
export const DOWNLOAD_FAILED = "The download did not finish. Check your connection and free disk space, then try again.";
export const CHECK_FAILED = "Could not check this computer.";

// aiMode null means "not known": claim nothing about the cloud (fail closed).
function cloudLineFor(aiMode: AiMode | null): string | null {
  return aiMode === "device-first" ? CLOUD_ASKS : aiMode === "device-only" ? ON_DEVICE_ONLY_LINE : null;
}

export function modelCopy(i: { status: SetupStatus; percent: number | null; aiMode: AiMode | null; checkFailed: boolean }): ModelCopy {
  if (i.checkFailed) return { title: null, line: CHECK_FAILED, cloudLine: null };
  switch (i.status) {
    case "checking":
      return { title: null, line: "Checking this computer…", cloudLine: null };
    case "available":
      return { title: null, line: "Gemini Nano is downloaded and ready on this computer. It runs inside Chrome.", cloudLine: null };
    case "downloadable":
      return { title: null, line: "Gemini Nano is not downloaded yet. It downloads once (about 4 GB) and needs about 22 GB of free disk space.", cloudLine: null };
    case "downloading":
      return {
        title: null,
        line: i.percent === null ? "Gemini Nano is downloading. You can keep browsing." : `Gemini Nano is downloading: ${i.percent}%. You can keep browsing.`,
        cloudLine: null,
      };
    case "preparing":
      return { title: "Getting the model ready", line: "This takes a minute or two after the download.", cloudLine: null };
    case "unavailable":
      return { title: "This computer cannot run the on-device model", line: NEEDS, cloudLine: cloudLineFor(i.aiMode) };
    case "no-interface":
      return { title: "Sidebar needs Google Chrome", line: "On-device needs Chrome 139 or later on a desktop or laptop.", cloudLine: cloudLineFor(i.aiMode) };
    case "failed":
      return { title: null, line: DOWNLOAD_FAILED, cloudLine: null };
  }
}
