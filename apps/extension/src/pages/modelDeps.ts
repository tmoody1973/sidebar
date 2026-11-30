import { getModelStatus, prepareModel } from "@sidebar/ai";
import type { ModelSetupDeps } from "@sidebar/ui";
import { startFirebase } from "../firebase";

// Chrome only starts the model download inside a click's short user-activation window. Starting the AI module when the page
// loads (not when the button is pressed) keeps that window for the download call itself. A failed start is not remembered
// by startFirebase, so pressing the button tries again.
void startFirebase().catch((error: unknown) => console.error("Firebase start failed", error));

// What Settings and Onboarding use to check and download the on-device model.
export const MODEL_DEPS: ModelSetupDeps = {
  getStatus: getModelStatus,
  prepare: async (onProgress) => {
    await startFirebase(); // already started at page load; a resolved promise costs no time
    await prepareModel(onProgress);
  },
};
