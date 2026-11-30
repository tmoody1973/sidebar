import { getModelStatus, prepareModel } from "@sidebar/ai";
import type { ModelSetupDeps } from "@sidebar/ui";
import { startFirebase } from "../firebase";

// What Settings and Onboarding use to check and download the on-device model. prepareModel needs the AI module started first.
export const MODEL_DEPS: ModelSetupDeps = {
  getStatus: getModelStatus,
  prepare: async (onProgress) => {
    await startFirebase();
    await prepareModel(onProgress);
  },
};
