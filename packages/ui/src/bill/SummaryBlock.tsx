import { useEffect, useState } from "react";
import { TooLongError } from "@sidebar/ai";
import { Badge } from "../Badge";

type Summarize = (input: { text: string; length: "page" }) => Promise<{ text: string; where: "on-device" }>;
type State = { kind: "loading" } | { kind: "done"; text: string } | { kind: "too-long" } | { kind: "none" } | { kind: "unavailable" };

// Summary ladder steps 1 and 4 (spec 7.3): on-device when it fits; the official link always.
export function SummaryBlock({ text, officialUrl, summarize }: { text: string | null; officialUrl: string; summarize: Summarize }) {
  const [state, setState] = useState<State>(text ? { kind: "loading" } : { kind: "none" });

  useEffect(() => {
    if (!text) return;
    let live = true;
    summarize({ text, length: "page" })
      .then((r) => live && setState({ kind: "done", text: r.text }))
      .catch((error: unknown) => live && setState({ kind: error instanceof TooLongError ? "too-long" : "unavailable" }));
    return () => {
      live = false;
    };
  }, [text, summarize]);

  const link = (
    <a href={officialUrl} target="_blank" rel="noreferrer" className="text-[#1F4FD8] underline">
      Read the official summary
    </a>
  );

  return (
    <section className="flex flex-col gap-3 rounded-xl border border-[#E4E7EC] bg-white px-6 py-5">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-[15px] font-semibold">Plain-language summary</h2>
        {state.kind === "done" && <Badge kind="on-device" />}
      </div>
      {state.kind === "loading" && <p className="text-sm text-[#344054]">Writing a plain-language summary on your device…</p>}
      {state.kind === "done" && <p className="text-[15px] leading-relaxed text-[#344054]">{state.text}</p>}
      {state.kind === "too-long" && <p className="text-sm text-[#344054]">This bill's official summary is too long to summarize on your device.</p>}
      {state.kind === "none" && <p className="text-sm text-[#344054]">No official summary is available yet.</p>}
      <p className="text-[13px] text-[#475467]">{link}</p>
    </section>
  );
}
