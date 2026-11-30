import { useEffect, useState } from "react";
import { TooLongError } from "@sidebar/ai";
import { Badge } from "../Badge";
import type { AiModeStore } from "../aiMode";
import { decideSummary, type CloudReason, type ConsentStore } from "../consent";
import { CloudConsent } from "./CloudConsent";

type Summarize = (input: { text: string; length: "page" }) => Promise<{ text: string; where: "on-device" }>;
export interface CloudOption {
  reason: (textLength: number) => Promise<CloudReason>;
  hybrid: (input: { text: string; length: "page"; label: string }) => Promise<{ text: string; where: "on-device" | "cloud" }>;
  consent: ConsentStore;
  aiMode: AiModeStore;
}
type State =
  | { kind: "loading" }
  | { kind: "done"; text: string; where: "on-device" | "cloud" }
  | { kind: "ask"; reason: "too-long" | "no-model" }
  | { kind: "too-long" }
  | { kind: "none" }
  | { kind: "unavailable" }
  | { kind: "cloud-failed" };

// Summary ladder (spec 7.3): 1 on-device when it fits; 2 too long or no on-device model -> consent, then the
// public official summary in the cloud (hybrid); 4 the official link always. Without `cloud`, steps 1 and 4 only.
export function SummaryBlock({ text, officialUrl, summarize, label = "this bill", cloud }: {
  text: string | null;
  officialUrl: string;
  summarize: Summarize;
  label?: string;
  cloud?: CloudOption;
}) {
  const [state, setState] = useState<State>(text ? { kind: "loading" } : { kind: "none" });

  const runCloud = (t: string, isLive: () => boolean) => {
    setState({ kind: "loading" });
    cloud!
      .hybrid({ text: t, length: "page", label })
      .then((r) => isLive() && setState({ kind: "done", text: r.text, where: r.where }))
      .catch((error: unknown) => {
        console.error("Cloud summary failed", error);
        if (isLive()) setState({ kind: "cloud-failed" });
      });
  };

  useEffect(() => {
    if (!text) return;
    let live = true;
    const isLive = () => live;
    const device = () =>
      summarize({ text, length: "page" })
        .then((r) => live && setState({ kind: "done", text: r.text, where: "on-device" }))
        .catch((error: unknown) => live && setState({ kind: error instanceof TooLongError ? "too-long" : "unavailable" }));
    if (!cloud) {
      void device();
    } else {
      void (async () => {
        try {
          const reason = await cloud.reason(text.length);
          const decision = decideSummary({ reason, consent: await cloud.consent.get(), mode: await cloud.aiMode.get() });
          if (!live) return;
          if (decision === "device") void device();
          else if (decision === "cloud") runCloud(text, isLive);
          else if (decision === "ask") setState({ kind: "ask", reason: reason! });
          else setState({ kind: reason === "too-long" ? "too-long" : "unavailable" });
        } catch (error) {
          // A setup step failed (sign-in, settings, storage): show the official link, never a spinner forever.
          console.error("Summary setup failed", error);
          if (live) setState({ kind: "unavailable" });
        }
      })();
    }
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- runCloud only reads props listed here
  }, [text, summarize, cloud, label]);

  const officialLink = (words: string) => (
    <a href={officialUrl} target="_blank" rel="noreferrer" className="text-[#1F4FD8] underline">
      {words}
    </a>
  );
  const link = officialLink("Read the official summary");

  return (
    <section className="flex flex-col gap-3 rounded-xl border border-[#E4E7EC] bg-white px-6 py-5">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-[15px] font-semibold">Plain-language summary</h2>
        {state.kind === "done" && <Badge kind={state.where === "cloud" ? "cloud" : "on-device"} />}
      </div>
      {state.kind === "loading" && <p className="text-sm text-[#344054]">Writing a plain-language summary…</p>}
      {state.kind === "ask" && text && (
        <CloudConsent
          label={label}
          reason={state.reason}
          onAccept={(remember) => {
            if (remember) void cloud!.consent.set("always");
            runCloud(text, () => true);
          }}
          onDecline={(remember) => {
            // Saved only when the reader ticks "Remember my choice"; otherwise the next bill asks again.
            if (remember) void cloud!.consent.set("never");
            setState({ kind: state.reason === "too-long" ? "too-long" : "unavailable" });
          }}
        />
      )}
      {state.kind === "done" && <p className="text-[15px] leading-relaxed text-[#344054]">{state.text}</p>}
      {state.kind === "too-long" && <p className="text-sm text-[#344054]">This bill's official summary is too long to summarize on your device.</p>}
      {state.kind === "none" && <p className="text-sm text-[#344054]">No official summary is available yet.</p>}
      {state.kind === "cloud-failed" && <p className="text-sm text-[#344054]">The cloud summary is not available right now. The official summary is linked below.</p>}
      <p className="text-[13px] text-[#475467]">{state.kind === "done" ? <>Written from the {officialLink("official summary")}.</> : link}</p>
    </section>
  );
}
