import { NOTHING_SENT } from "./articleRows";
import type { StateAction, StateCard } from "./StateCard";

type StateCardProps = Parameters<typeof StateCard>[0];

// Chrome's page on the built-in AI (Prompt API / Gemini Nano) hardware requirements (one copy, shared with Settings).
import { REQUIREMENTS_URL } from "@sidebar/ui";
export { REQUIREMENTS_URL };

// The model statuses with no on-device model to read with: the panel shows one of these screens.
export const NO_MODEL_STATUSES = ["no-interface", "unavailable", "downloadable", "downloading", "preparing"] as const;
export type NoModelStatus = (typeof NO_MODEL_STATUSES)[number];
export const isNoModel = (status: string): status is NoModelStatus => (NO_MODEL_STATUSES as readonly string[]).includes(status);

// Whether the cloud is offered here, and if not, whether the reader's own setting is why:
// offered; device-only (AI mode On-device only); never (saved cloud consent Never); off (settings not read, or unreadable).
export type CloudOffer = "offered" | "device-only" | "never" | "off";

const CLOUD_FOOT = "Using the cloud would send this article's text. Nothing is sent unless you choose it.";
const UNSUPPORTED_FOOT = "On-device needs Chrome 139 or later on a desktop or laptop.";
const ON_DEVICE_ONLY = "Sidebar is set to On-device only, so it will not use the cloud.";
const CONSENT_NEVER = "Cloud consent is set to Never, so Sidebar will not use the cloud. You can change this in Settings.";

// The no-model screens of mockups/States.dc.html: one card, and a foot line outside it that the panel pins directly
// above its footer (App.tsx), as in the mockup.
// `nothingSent`: nothing has left the device from this panel since it opened. Only then may the foot line say so; this
// screen is about no particular article, so anything sent for any article (or not knowing) leaves the line out.
export function noModelScreen({ status, progress, cloud: offer, waiting, nothingSent, onGetModel, onWait, onUseCloud }: {
  status: NoModelStatus;
  progress: number;
  cloud: CloudOffer;
  waiting: boolean;
  nothingSent: boolean;
  onGetModel: () => void;
  onWait: () => void;
  onUseCloud: () => void;
}): { card: StateCardProps; footLine: string | null } {
  const cloud = offer === "offered";
  const useCloud: StateAction | undefined = cloud ? { label: "Use cloud for this article", onPress: onUseCloud } : undefined;
  const learn: StateAction = { label: "Learn what is needed", href: REQUIREMENTS_URL };
  // Why there is no cloud button, when the reader's own setting is the reason.
  const lockedNote = offer === "device-only" ? ` ${ON_DEVICE_ONLY}` : offer === "never" ? ` ${CONSENT_NEVER}` : "";
  const waitingNote = waiting ? " Sidebar will read this article when the download finishes." : "";
  const quiet = nothingSent ? NOTHING_SENT : null;
  const percent = Number.isFinite(progress) ? Math.min(100, Math.max(0, Math.round(progress * 100))) : 0;

  switch (status) {
    case "downloading":
      return {
        card: {
          title: `The on-device model is downloading${percent > 0 ? ` (${percent}%)` : ""}`,
          body: `This happens once and takes a few minutes.${cloud ? " You can wait, or use the cloud for this article only." : ""}${waitingNote}`,
          progress: percent,
          primary: waiting ? undefined : { label: "Wait for download", onPress: onWait },
          secondary: useCloud,
        },
        footLine: cloud ? CLOUD_FOOT : quiet,
      };
    case "preparing":
      return { card: { title: "Getting the model ready", body: "This takes a minute or two after the download.", primary: undefined, secondary: useCloud }, footLine: cloud ? CLOUD_FOOT : quiet };
    case "downloadable":
      return {
        card: {
          title: "Get the on-device model",
          body: "Sidebar reads articles with a model that runs on this computer. It downloads once (about 4 GB) and takes a few minutes.",
          primary: { label: "Get the on-device model", onPress: onGetModel },
          secondary: useCloud,
        },
        footLine: cloud ? CLOUD_FOOT : quiet,
      };
    default: {
      const noInterface = status === "no-interface";
      const lead = noInterface
        ? "The on-device model is only available in Google Chrome on a desktop or laptop."
        : "Sidebar reads articles on your device, so it cannot read them on this computer.";
      return {
        card: {
          title: noInterface ? "Sidebar needs Google Chrome" : "This computer cannot run the on-device model",
          body: cloud
            ? noInterface
              ? `${lead} You can still use Sidebar with the cloud model. It will ask before sending any article text.`
              : "You can still use Sidebar with the cloud model. It will ask before sending any article text."
            : `${lead}${lockedNote}`,
          // Without a cloud button, the requirements link is the only way forward and takes the primary position.
          primary: cloud ? { label: "Continue with cloud", onPress: onUseCloud } : learn,
          secondary: cloud ? learn : undefined,
        },
        footLine: cloud ? UNSUPPORTED_FOOT : quiet,
      };
    }
  }
}

export function FootLine({ text }: { text: string }) {
  return <p className="text-xs leading-normal text-[#475467]">{text}</p>;
}
