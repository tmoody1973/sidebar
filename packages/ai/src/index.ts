import type { Ledger } from "@sidebar/core";
import type { FirebaseApp } from "firebase/app";
import { getAI, GoogleAIBackend, type GenerativeModel } from "firebase/ai";
import { DEFAULT_AI_CONFIG, type AiConfig } from "./config";
import { OnDeviceUnavailableError, getModelStatus } from "./guard";
import { createPrivateModels } from "./private";
import { createPublicModels } from "./public";
import { setState } from "./state";

export { DEFAULT_AI_CONFIG, type AiConfig } from "./config";
export { assertOnDeviceReady, getModelStatus, OnDeviceUnavailableError, warmUp, type ModelStatus } from "./guard";
export { checkCandidates, checkTitleFits, findIssues, judgeRelatedMany, type CandidateCheck, type Issues, type Lawmaker, type RelatedJudgment, type TitleFit } from "./private";
export { approveCloudStep, cloudReader, CloudNotApprovedError, finishCloudStep, type CloudApproval } from "./consented";
export { cloudReason, summarizeOfficial, summarizeOfficialHybrid, TooLongError } from "./public";

let anyModel: GenerativeModel | null = null;

// cloudAllowed: is the reader's AI mode "device-first" right now? Asked before every consented cloud call.
export function initAi(deps: { app: FirebaseApp; ledger: Ledger; config?: AiConfig; cloudAllowed: () => Promise<boolean> }): void {
  const ai = getAI(deps.app, { backend: new GoogleAIBackend() });
  setState({ ai, ledger: deps.ledger, config: deps.config ?? DEFAULT_AI_CONFIG, cloudAllowed: deps.cloudAllowed });
  createPrivateModels(ai);
  anyModel = createPublicModels(ai);
}

// Starts the one-time model download. Chrome requires this to follow a user click.
export async function prepareModel(onProgress: (fraction: number) => void): Promise<void> {
  const status = await getModelStatus();
  if (status === "no-interface" || status === "unavailable") throw new OnDeviceUnavailableError(status);
  if (!anyModel) throw new Error("AI module used before initAi()");
  await anyModel.initializeDeviceModel(onProgress);
}
export type { Votes } from "@sidebar/core";
