import { useState, type ReactNode } from "react";
import { Button, Input, Label, ListBox, Select, TextField, ToggleButton, ToggleButtonGroup } from "@heroui/react";
import { OPTION_CLASS } from "../AiModeControl";
import { ModelBar } from "../model/ModelBar";
import { useModelSetup, type ModelSetupDeps } from "../model/useModelSetup";
import { VIEW_NOTE } from "../settings/AboutYouGroup";
import type { SettingsScope } from "../settings/SettingsPage";
import type { SettingsStore } from "../settings/store";
import { useDeviceSetting } from "../settings/useDeviceSetting";
import { PERSONAL_CONTEXT_PLACEHOLDER } from "../settings/PersonalContext";
import { SHORTENED, usePersonalContext } from "../settings/usePersonalContext";
import { onboardingSteps, type StepView } from "./steps";

export interface OnboardingPageProps {
  settings: SettingsStore;
  scope: SettingsScope;
  model: ModelSetupDeps;
  docketHref: string;
  // The Chrome Web Store listing, or null until it exists (decision D7a).
  installUrl: string | null;
  // The website's install steps (download link and the README's setup steps). Null in the extension, which is already installed.
  install: { downloadUrl: string; sourceUrl: string } | null;
}

const BUTTON = "h-11 min-h-11 rounded-lg px-4 text-sm font-semibold";
const SECONDARY = `${BUTTON} border border-[#D0D5DD] bg-white text-[#101828]`;
const PRIMARY = `${BUTTON} border-none bg-[#1F4FD8] text-white`;
const LINK_BUTTON = "inline-flex items-center justify-center no-underline";
const FOCUS = "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1F4FD8]";
const CIRCLE: Record<StepView["state"], string> = {
  done: "bg-[#0B6B50] text-white",
  current: "bg-[#1F4FD8] text-white",
  upcoming: "bg-[#F0F2F5] text-[#344054]",
  blocked: "bg-[#F0F2F5] text-[#344054]",
  skipped: "bg-[#F0F2F5] text-[#344054]",
};

// NEW WORDING for the owner to review (plan 2A): the install block, the third card's corrected claim about what is sent, the step 3 label.
const CARD3 = "Very long bills, and computers without the on-device model, need a bigger model. Sidebar asks first and shows exactly what will be sent, unless you chose Always allow for public bill summaries.";
const REQUIREMENTS =
  "Needs Google Chrome 139 or later on a desktop or laptop. The on-device model is a one-time download of about 4 GB and needs about 22 GB of free disk space.";
const INSTALL_STEPS = [
  "Unzip it.",
  "In Chrome, open chrome://extensions, turn on Developer mode, click Load unpacked and choose the unzipped folder.",
  "Pin Sidebar from the puzzle-piece menu, open a news story that names a bill, and click the Sidebar icon.",
] as const;

function Chip({ children }: { children: ReactNode }) {
  return <span className="rounded-xl bg-[#E3F4EE] px-3 py-1.5 text-[13px] font-semibold text-[#0B6B50]">{children}</span>;
}
function GreyChip({ children }: { children: ReactNode }) {
  return <span className="rounded-xl bg-[#F0F2F5] px-3 py-1.5 text-[13px] font-semibold text-[#344054]">{children}</span>;
}

function StepCard({ n, view, top = false, children, aside }: { n: number; view: StepView; top?: boolean; children?: ReactNode; aside?: ReactNode }) {
  const current = view.state === "current";
  return (
    <section
      aria-labelledby={`step-${n}`}
      className={`flex flex-wrap gap-4 rounded-xl bg-white px-6 py-5 ${top ? "items-start" : "items-center"} ${current ? "border-2 border-[#1F4FD8]" : "border border-[#E4E7EC]"}`}
    >
      <div aria-hidden="true" className={`flex size-9 flex-none items-center justify-center rounded-full font-semibold ${CIRCLE[view.state]}`}>{n}</div>
      <div className="flex min-w-0 flex-[1_1_320px] flex-col gap-2">{children}</div>
      {aside}
      {view.chip && (view.state === "done" ? <Chip>{view.chip}</Chip> : <GreyChip>{view.chip}</GreyChip>)}
    </section>
  );
}

const StepTitle = ({ n, children }: { n: number; children: ReactNode }) => <h2 id={`step-${n}`} className="text-[17px] font-semibold">{children}</h2>;
const Line = ({ children }: { children: ReactNode }) => <p className="-mt-1 text-sm text-[#475467]">{children}</p>;

function InstallBlock({ install }: { install: { downloadUrl: string; sourceUrl: string } }) {
  return (
    <section id="install" aria-labelledby="install-heading" className="flex flex-col gap-3 rounded-xl border border-[#E4E7EC] bg-white px-6 py-5">
      <h2 id="install-heading" className="text-[17px] font-semibold">Install Sidebar in Chrome</h2>
      <ol className="flex list-decimal flex-col gap-2.5 pl-5 text-sm text-[#344054] marker:font-semibold">
        <li className="pl-1">
          <a href={install.downloadUrl} className={`${PRIMARY} ${LINK_BUTTON} ${FOCUS}`}>Download Sidebar for Chrome</a>
        </li>
        {INSTALL_STEPS.map((text) => (
          <li key={text} className="pl-1 leading-6">{text}</li>
        ))}
      </ol>
      <p className="text-[13px] text-[#475467]">{REQUIREMENTS}</p>
      <a href={install.sourceUrl} className={`inline-flex min-h-11 items-center self-start text-sm font-semibold text-[#1F4FD8] underline ${FOCUS}`}>Build it from the code</a>
    </section>
  );
}

// mockups/Onboarding.dc.html: full page, no shell. The website adds the install steps at the top (owner request, 2026-11-30).
export function OnboardingPage({ settings, scope, model, docketHref, installUrl, install }: OnboardingPageProps) {
  const { status, percent, checkFailed, check, download } = useModelSetup(model);
  const aiMode = useDeviceSetting(settings, "aiMode").value;
  const view = useDeviceSetting(settings, "view");
  const location = useDeviceSetting(settings, "location");
  const [skipped, setSkipped] = useState(false);
  const steps = onboardingSteps({ status, percent, aiMode, skipped, scope, installUrl, checkFailed });
  const cloudAllowed = aiMode === "device-first";

  // Step 4 records Wisconsin as the state the first time the reader tells Sidebar anything about themselves.
  const rememberState = () => {
    if (location.value === null) location.choose({ state: "WI", congressional: null, stateSenate: null, assembly: null });
  };
  const ctx = usePersonalContext(settings, rememberState);

  const downloading = status === "downloading" || status === "preparing";
  const canDownload = status === "downloadable" || status === "failed";
  const skipButton = cloudAllowed && !skipped && (canDownload || status === "downloading") && (
    <Button variant="secondary" className={SECONDARY} onPress={() => setSkipped(true)}>Use cloud only instead</Button>
  );

  return (
    <div className="box-border flex min-h-screen flex-col items-center gap-7 bg-[#F6F7F9] px-6 py-10 text-[#101828]">
      <div className="flex w-full max-w-[1040px] flex-wrap items-center justify-between gap-3">
        <div className="font-display text-xl font-semibold">Sidebar</div>
        <a href={docketHref} className={`inline-flex min-h-11 items-center text-sm text-[#1F4FD8] ${FOCUS}`}>Skip setup</a>
      </div>

      <div className="flex w-full max-w-[1040px] flex-col gap-2">
        <h1 className="font-display text-4xl font-semibold leading-[1.15]">The law behind the news, read privately.</h1>
        <p className="max-w-[640px] text-[17px] leading-normal text-[#344054]">Sidebar finds the legislation behind any story, on your own computer. Three things to know, then four quick steps.</p>
      </div>

      {install && <div className="w-full max-w-[1040px]"><InstallBlock install={install} /></div>}

      <div className="grid w-full max-w-[1040px] grid-cols-[repeat(auto-fit,minmax(240px,1fr))] gap-4">
        <div className="flex flex-col gap-1.5 rounded-xl bg-[#E3F4EE] p-5 text-[#0B6B50]">
          <div className="text-[15px] font-semibold">It reads on your device</div>
          <div className="text-sm leading-normal">An AI model inside Chrome reads the article. It stays on your computer unless you approve sending it.</div>
        </div>
        <div className="flex flex-col gap-1.5 rounded-xl border border-[#E4E7EC] bg-white p-5">
          <div className="text-[15px] font-semibold">It looks up public records</div>
          <div className="text-sm leading-normal text-[#344054]">Only a bill number or a few topic words are sent, to official legislative sources.</div>
        </div>
        <div className="flex flex-col gap-1.5 rounded-xl bg-[#FDF0E1] p-5 text-[#7A3A05]">
          <div className="text-[15px] font-semibold">It asks before using the cloud</div>
          <div className="text-sm leading-normal">{CARD3}</div>
        </div>
      </div>

      <div className="flex w-full max-w-[1040px] flex-col gap-3">
        <StepCard n={1} view={steps[0]}>
          <StepTitle n={1}>{steps[0].title}</StepTitle>
          <Line>{steps[0].line}</Line>
          {checkFailed && <Button variant="secondary" className={`${SECONDARY} self-start`} onPress={check}>Try again</Button>}
        </StepCard>

        <StepCard
          n={2}
          view={steps[1]}
          aside={
            (canDownload || status === "downloading" || status === "preparing") && !skipped ? (
              <div className="flex flex-wrap gap-2">
                {canDownload && <Button variant={install ? "secondary" : "primary"} className={install ? SECONDARY : PRIMARY} onPress={download}>{status === "failed" ? "Try again" : "Get the on-device model"}</Button>}
                {skipButton}
              </div>
            ) : undefined
          }
        >
          <StepTitle n={2}>{steps[1].title}</StepTitle>
          {downloading ? (
            <>
              <Line>A one-time download that takes several minutes. You can keep browsing.</Line>
              <ModelBar
                percent={status === "preparing" ? 100 : percent}
                label={status === "preparing" ? "Getting the model ready" : percent === null ? "Downloading" : `Download ${percent} percent complete`}
                fill="bg-[#1F4FD8]"
                track="bg-[#E4E7EC]"
              />
              <p role="status" className="text-[13px] text-[#344054]">{steps[1].line}</p>
            </>
          ) : (
            <Line>{steps[1].line}</Line>
          )}
        </StepCard>

        <StepCard
          n={3}
          view={steps[2]}
          aside={
            scope === "website" ? (
              installUrl ? (
                <a href={installUrl} className={`${install ? SECONDARY : PRIMARY} ${LINK_BUTTON} ${FOCUS}`}>Add to Chrome</a>
              ) : (
                <a href="#install" className={`${SECONDARY} ${LINK_BUTTON} ${FOCUS}`}>How to add the extension</a>
              )
            ) : undefined
          }
        >
          <StepTitle n={3}>{steps[2].title}</StepTitle>
          <Line>{steps[2].line}</Line>
        </StepCard>

        <StepCard n={4} view={steps[3]} top>
          <div className="flex flex-wrap items-center gap-2">
            <StepTitle n={4}>{steps[3].title}</StepTitle>
            <span className="rounded-[10px] bg-[#E3F4EE] px-[9px] py-1 text-xs font-medium text-[#0B6B50]">Never leaves this device</span>
          </div>
          <ToggleButtonGroup
            aria-label="How you will use Sidebar"
            selectionMode="single"
            disallowEmptySelection
            isDetached
            selectedKeys={view.value === null ? [] : [view.value]}
            onSelectionChange={(keys) => {
              const [id] = [...keys];
              if (id === "citizen") {
                view.choose("citizen");
                rememberState();
              }
            }}
            className="flex-wrap gap-1.5"
          >
            <ToggleButton id="citizen" className={OPTION_CLASS}>Citizen</ToggleButton>
            <ToggleButton id="journalist" isDisabled className={OPTION_CLASS}>Journalist</ToggleButton>
            <ToggleButton id="student" isDisabled className={OPTION_CLASS}>Student</ToggleButton>
          </ToggleButtonGroup>
          <p className="text-[13px] text-[#475467]">{VIEW_NOTE}</p>
          {view.note && <p role="alert" className="text-[13px] text-[#B42318]">{view.note}</p>}
          <div className="flex flex-wrap gap-2">
            <Select value="WI" onChange={rememberState} className="flex flex-[1_1_160px] flex-col gap-1.5">
              <Label className="text-[13px] font-medium">State</Label>
              <Select.Trigger className="h-11 min-h-11 w-full justify-between rounded-lg border border-[#D0D5DD] bg-white px-2.5 text-sm shadow-none">
                <Select.Value className="text-sm">{() => "Wisconsin"}</Select.Value>
                <Select.Indicator />
              </Select.Trigger>
              <Select.Popover>
                <ListBox>
                  <ListBox.Item id="WI" textValue="Wisconsin" className="min-h-11">Wisconsin<ListBox.ItemIndicator /></ListBox.Item>
                </ListBox>
              </Select.Popover>
            </Select>
            <TextField value={ctx.draft} onChange={ctx.change} onBlur={ctx.blur} isDisabled={!ctx.known} className="flex flex-[3_1_320px] flex-col gap-1.5">
              <Label className="text-[13px] font-medium">A sentence about you, so bills can be explained in your terms</Label>
              <Input placeholder={PERSONAL_CONTEXT_PLACEHOLDER} className="h-11 min-h-11 rounded-lg border border-[#D0D5DD] bg-white px-3 text-sm" />
            </TextField>
          </div>
          {ctx.shortened && <p className="text-[13px] text-[#475467]">{SHORTENED}</p>}
          {ctx.note && <p role="alert" className="text-[13px] text-[#B42318]">{ctx.note}</p>}
        </StepCard>
      </div>

      <div className="flex w-full max-w-[1040px] flex-wrap items-center justify-between gap-3">
        <div className="text-[13px] text-[#475467]">No account needed. You can sign in later to sync across devices.</div>
        <a href={docketHref} className={`box-border flex h-12 items-center rounded-lg px-5 text-[15px] font-semibold no-underline ${install ? "border border-[#D0D5DD] bg-white text-[#101828]" : "bg-[#101828] text-white"} ${FOCUS}`}>Go to my docket</a>
      </div>
    </div>
  );
}
