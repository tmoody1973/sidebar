import { Button, Link } from "@heroui/react";
import { modelCopy } from "../model/modelCopy";
import { ModelBar } from "../model/ModelBar";
import { REQUIREMENTS_URL, useModelSetup, type ModelSetupDeps } from "../model/useModelSetup";
import type { SettingsStore } from "./store";
import { useDeviceSetting } from "./useDeviceSetting";

const BUTTON = "h-11 min-h-11 rounded-lg border border-[#D0D5DD] bg-white px-[14px] text-sm font-semibold text-[#101828]";

// mockups/Settings.dc.html lines 31-39: the On-device model card.
export function ModelCard({ settings, model }: { settings: SettingsStore; model: ModelSetupDeps }) {
  const { status, percent, checkFailed, check, download } = useModelSetup(model);
  const aiMode = useDeviceSetting(settings, "aiMode").value;
  const copy = modelCopy({ status, percent, aiMode, checkFailed });

  // The bar: full green when ready; a blue/grey progress while it downloads; empty before; hidden where it means nothing.
  const bar =
    status === "available" ? { percent: 100, label: "Download complete", fill: "bg-[#0B6B50]", track: "bg-[#0B6B50]" }
    : status === "downloadable" ? { percent: 0, label: "Not downloaded", fill: "bg-[#1F4FD8]", track: "bg-[#E4E7EC]" }
    : status === "downloading" ? { percent, label: percent === null ? "Downloading" : `Download ${percent} percent complete`, fill: "bg-[#1F4FD8]", track: "bg-[#E4E7EC]" }
    : status === "preparing" ? { percent: 100, label: "Getting the model ready", fill: "bg-[#1F4FD8]", track: "bg-[#E4E7EC]" }
    : null;

  const action =
    checkFailed ? { label: "Try again", run: check }
    : status === "available" ? { label: "Check this device", run: check }
    : status === "downloadable" ? { label: "Get the on-device model", run: download }
    : status === "failed" ? { label: "Try again", run: download }
    : status === "unavailable" || status === "no-interface" ? { label: "Check this device", run: check }
    : null;

  return (
    <section aria-labelledby="model-heading" className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-[#E4E7EC] bg-white px-6 py-5">
      <div className="min-w-0 flex-[1_1_320px]">
        <h2 id="model-heading" className="text-[17px] font-semibold">On-device model</h2>
        {copy.title && <p className="mt-1 text-sm font-semibold">{copy.title}</p>}
        <p role="status" className={`${copy.title ? "mt-0.5" : "mt-1"} text-sm text-[#475467]`}>{copy.line}</p>
        {copy.cloudLine && <p className="mt-1 text-sm text-[#475467]">{copy.cloudLine}</p>}
        {(status === "unavailable") && !checkFailed && (
          <Link href={REQUIREMENTS_URL} target="_blank" rel="noreferrer" className="mt-1 inline-flex min-h-11 items-center text-sm font-semibold text-[#1F4FD8]">
            Learn what is needed
          </Link>
        )}
        {bar && !checkFailed && (
          <div className="mt-3">
            <ModelBar {...bar} />
          </div>
        )}
      </div>
      {action && (
        <Button variant="secondary" onPress={action.run} className={BUTTON}>
          {action.label}
        </Button>
      )}
    </section>
  );
}
