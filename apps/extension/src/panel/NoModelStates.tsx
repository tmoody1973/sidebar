import type { AiMode } from "@sidebar/ui";
import { NOTHING_SENT } from "./articleRows";
import { StateCard, type StateAction } from "./StateCard";

// Chrome's page on the built-in AI (Prompt API / Gemini Nano) hardware requirements.
export const REQUIREMENTS_URL = "https://developer.chrome.com/docs/ai/prompt-api#hardware-requirements";

export type NoModelStatus = "downloadable" | "downloading" | "preparing" | "unavailable" | "no-interface";

const CLOUD_FOOT = "Using the cloud would send this article's text. Nothing is sent unless you choose it.";
const UNSUPPORTED_FOOT = "On-device needs Chrome 139 or later on a desktop or laptop.";
const ON_DEVICE_ONLY = "Sidebar is set to On-device only, so it will not use the cloud.";
const CONSENT_NEVER = "Cloud consent is set to Never, so Sidebar will not use the cloud. You can change this in Settings.";

// The no-model screens of mockups/States.dc.html: one card, then the foot line outside it.
// `cloudReady` stays false until the cloud reading flow is wired; with it false (or On-device only, or "never" consent) no cloud button shows.
// `nothingSent`: nothing has left the device from this panel since it opened. Only then may the foot line say so; this
// screen is about no particular article, so anything sent for any article (or not knowing) leaves the line out.
export function NoModelStates({ status, progress, mode, consentNever, waiting, cloudReady = false, nothingSent, onGetModel, onWait, onUseCloud }: {
  status: NoModelStatus;
  progress: number;
  mode: AiMode;
  consentNever: boolean;
  waiting: boolean;
  cloudReady?: boolean;
  nothingSent: boolean;
  onGetModel: () => void;
  onWait: () => void;
  onUseCloud: () => void;
}) {
  const cloud = cloudReady && mode !== "device-only" && !consentNever;
  const useCloud: StateAction | undefined = cloud ? { label: "Use cloud for this article", onPress: onUseCloud } : undefined;
  const learn: StateAction = { label: "Learn what is needed", href: REQUIREMENTS_URL };
  // Why there is no cloud button, when the reader's own setting is the reason (device-only wins when both apply).
  const lockedNote = mode === "device-only" ? ` ${ON_DEVICE_ONLY}` : consentNever ? ` ${CONSENT_NEVER}` : "";
  const waitingNote = waiting ? " Sidebar will read this article when the download finishes." : "";
  const quiet = nothingSent ? NOTHING_SENT : null;
  const foot = cloud ? CLOUD_FOOT : quiet;
  const percent = Number.isFinite(progress) ? Math.min(100, Math.max(0, Math.round(progress * 100))) : 0;

  let card: Parameters<typeof StateCard>[0];
  let footLine = foot;
  switch (status) {
    case "downloading":
      card = {
        title: `The on-device model is downloading${percent > 0 ? ` (${percent}%)` : ""}`,
        body: `This happens once and takes a few minutes.${cloud ? " You can wait, or use the cloud for this article only." : ""}${waitingNote}`,
        progress: percent,
        primary: waiting ? undefined : { label: "Wait for download", onPress: onWait },
        secondary: useCloud,
      };
      break;
    case "preparing":
      card = { title: "Getting the model ready", body: "This takes a minute or two after the download.", primary: undefined, secondary: useCloud };
      break;
    case "downloadable":
      card = {
        title: "Get the on-device model",
        body: "Sidebar reads articles with a model that runs on this computer. It downloads once (about 4 GB) and takes a few minutes.",
        primary: { label: "Get the on-device model", onPress: onGetModel },
        secondary: useCloud,
      };
      break;
    default: {
      const noInterface = status === "no-interface";
      const lead = noInterface
        ? "The on-device model is only available in Google Chrome on a desktop or laptop."
        : "Sidebar reads articles on your device, so it cannot read them on this computer.";
      footLine = cloud ? UNSUPPORTED_FOOT : quiet;
      card = {
        title: noInterface ? "Sidebar needs Google Chrome" : "This computer cannot run the on-device model",
        body: cloud
          ? noInterface
            ? `${lead} You can still use Sidebar with the cloud model. It will ask before sending any article text.`
            : "You can still use Sidebar with the cloud model. It will ask before sending any article text."
          : `${lead}${lockedNote}`,
        // Without a cloud button, the requirements link is the only way forward and takes the primary position.
        primary: cloud ? { label: "Continue with cloud", onPress: onUseCloud } : learn,
        secondary: cloud ? learn : undefined,
      };
    }
  }

  return (
    <>
      <StateCard {...card} />
      {footLine && <p className="mt-auto text-xs leading-normal text-[#475467]">{footLine}</p>}
    </>
  );
}
