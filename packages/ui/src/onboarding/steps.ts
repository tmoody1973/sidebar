import type { AiMode } from "../aiMode";
import { CHECK_FAILED, DOWNLOAD_FAILED, modelCopy, ON_DEVICE_ONLY_LINE } from "../model/modelCopy";
import type { SetupStatus } from "../model/useModelSetup";

export interface StepView {
  state: "done" | "current" | "upcoming" | "blocked" | "skipped";
  title: string;
  line: string;
  chip: string | null;
}

export interface StepInput {
  status: SetupStatus;
  percent: number | null;
  /** The reader's AI mode; null while unknown (nothing is claimed about the cloud). */
  aiMode: AiMode | null;
  /** The reader pressed "Use cloud only instead" on this page. Stores nothing (decision D5a). */
  skipped: boolean;
  scope: "website" | "extension";
  /** The Chrome Web Store listing, or null until it exists (decision D7a). */
  installUrl: string | null;
  checkFailed: boolean;
}

// Wording: the design's lines; the rest is NEW WORDING for the owner to review (plan 2A, "Four states").
export const STEP_TITLES = [
  "Check this computer",
  "Download the on-device model",
  "Add the Chrome extension",
  "After your first bill: tell Sidebar about you (optional)",
] as const;
const SUPPORTED = "Chrome 139 or later on a desktop or laptop. This computer is supported.";
const DOWNLOAD_DEFAULT = "A one-time download that takes several minutes. You can keep browsing.";
const DOWNLOAD_DOWNLOADABLE = "A one-time download of about 4 GB that takes several minutes. You can keep browsing.";
const READY = "Ready. It runs inside Chrome.";
const CLOUD_INSTEAD = "This computer cannot run the on-device model. Sidebar can read an article in the cloud instead, and asks you every time.";
const SKIPPED_LINE = "Sidebar will ask you before each article is read in the cloud.";
const EXTENSION_ADDED = "Sidebar is added to Chrome.";
const EXTENSION_LINE = "Puts the Sidebar button next to your address bar. It reads a page only when you click it.";
const NOT_SUPPORTED = "Not supported";
const DONE = "Done";

export const isUnsupported = (s: SetupStatus) => s === "unavailable" || s === "no-interface";

function step1(i: StepInput): Omit<StepView, "title"> {
  if (i.checkFailed) return { state: "current", line: CHECK_FAILED, chip: null };
  if (i.status === "checking") return { state: "current", line: "Checking this computer…", chip: null };
  if (isUnsupported(i.status)) {
    const c = modelCopy({ status: i.status, percent: null, aiMode: null, checkFailed: false });
    return { state: "blocked", line: `${c.title}. ${c.line}`, chip: NOT_SUPPORTED };
  }
  return { state: "done", line: SUPPORTED, chip: DONE };
}

function step2(i: StepInput): Omit<StepView, "title"> {
  if (i.checkFailed || i.status === "checking") return { state: "upcoming", line: DOWNLOAD_DEFAULT, chip: null };
  if (i.status === "available") return { state: "done", line: READY, chip: DONE };
  if (isUnsupported(i.status)) {
    return { state: "blocked", line: i.aiMode === "device-only" ? ON_DEVICE_ONLY_LINE : i.aiMode === "device-first" ? CLOUD_INSTEAD : "This computer cannot run the on-device model.", chip: null };
  }
  // "Use cloud only instead" is hidden in On-device only mode, so a skip cannot apply there.
  if (i.skipped && i.aiMode !== "device-only") return { state: "skipped", line: SKIPPED_LINE, chip: "Skipped" };
  switch (i.status) {
    case "downloading": return { state: "current", line: i.percent === null ? "Downloading…" : `Downloading: ${i.percent}%`, chip: null };
    case "preparing": return { state: "current", line: "Getting the model ready. This takes a minute or two after the download.", chip: null };
    case "failed": return { state: "current", line: DOWNLOAD_FAILED, chip: null };
    default: return { state: "current", line: DOWNLOAD_DOWNLOADABLE, chip: null };
  }
}

// The four steps of mockups/Onboarding.dc.html. Current = the first of steps 1 to 3 that is not settled
// (done, skipped or blocked); when all three are settled, the optional step 4.
export function onboardingSteps(i: StepInput): [StepView, StepView, StepView, StepView] {
  const three: Omit<StepView, "title">[] = [
    step1(i),
    step2(i),
    i.scope === "extension" ? { state: "done", line: EXTENSION_ADDED, chip: DONE } : { state: "upcoming", line: EXTENSION_LINE, chip: null },
  ];
  const settled = (s: Omit<StepView, "title">) => s.state === "done" || s.state === "skipped" || s.state === "blocked";
  // A step that is not settled and comes after the first unsettled one waits its turn.
  const firstOpen = three.findIndex((s) => !settled(s));
  const withTurn = three.map((s, n): Omit<StepView, "title"> => (settled(s) ? s : n === firstOpen ? { ...s, state: "current" } : { ...s, state: "upcoming" }));
  const four: Omit<StepView, "title"> = {
    state: firstOpen === -1 ? "current" : "upcoming",
    line: "",
    chip: null,
  };
  const all = [...withTurn, four];
  return all.map((s, n) => ({ ...s, title: STEP_TITLES[n]! })) as [StepView, StepView, StepView, StepView];
}
