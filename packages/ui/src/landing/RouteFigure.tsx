import type { CSSProperties } from "react";
import { Badge } from "../Badge";
import { ROUTES, type Route } from "./copy";

// The page's one diagram: three lanes across the edge of the reader's computer. Crisp geometry, not a picture.
// Lines draw in once, lane by lane (see .sb-draw in LandingPage's styles); with reduced motion they are simply there.

// Where the edge of the computer sits across every lane: further left on phones, so the cloud side has room.
const SPLIT = "grid-cols-[47%_1fr] sm:grid-cols-[58%_1fr]";

const INK: Record<Route["kind"], { line: string; node: string }> = {
  "on-device": { line: "bg-[#0B6B50]", node: "border-[#0B6B50] bg-[#E3F4EE] text-[#0B6B50]" },
  cloud: { line: "bg-[#B45309]", node: "border-[#B45309] bg-[#FDF0E1] text-[#7A3A05]" },
  lookup: { line: "bg-[#475467]", node: "border-[#475467] bg-[#F0F2F5] text-[#344054]" },
};

const at = (seconds: number): CSSProperties => ({ animationDelay: `${seconds}s` });

// A dashed segment is a way out that opens only as an exception (article text, when there is no on-device model).
const DASHED: Record<Route["kind"], string> = { "on-device": "border-[#0B6B50]", cloud: "border-[#B45309]", lookup: "border-[#475467]" };

function Seg({ kind, delay, dashed = false }: { kind: Route["kind"]; delay: number; dashed?: boolean }) {
  const ink = dashed ? `h-0 border-t-2 border-dashed ${DASHED[kind]}` : `h-0.5 ${INK[kind].line}`;
  return <span className={`sb-draw min-w-3 flex-1 ${ink}`} style={at(delay)} />;
}

// On phones the lane is too narrow for "Gemini Nano" and "Gemini, cloud" beside the gate: show "Nano" and "Cloud".
// The diagram is aria-hidden; each lane's sentence below it names the models in full.
const short = (label: string) => {
  const s = label.replace(/^Gemini,? /, "");
  return s.charAt(0).toUpperCase() + s.slice(1);
};

function Node({ kind, label, delay }: { kind: Route["kind"]; label: string; delay: number }) {
  const brief = short(label);
  return (
    <span className={`sb-pop shrink-0 rounded-md border px-1.5 py-1 text-xs font-semibold sm:px-2 leading-tight ${INK[kind].node}`} style={at(delay)}>
      {brief === label ? label : <><span className="sm:hidden">{brief}</span><span className="hidden sm:inline">{label}</span></>}
    </span>
  );
}

function Lane({ lane, start }: { lane: Route; start: number }) {
  const { kind } = lane;
  // The part on this computer is drawn in the device's colour whenever the model reads it there.
  const near = lane.device ? "on-device" : kind;
  return (
    <li className="flex flex-col gap-2.5">
      <div className="flex flex-wrap items-center gap-2">
        {lane.badges.map((b) => <Badge key={b} kind={b} />)}
        <span className="text-[15px] font-semibold text-[#101828]">{lane.what}</span>
      </div>
      <div aria-hidden="true" className={`relative grid h-9 items-center ${SPLIT}`}>
        <div className="flex items-center gap-1.5 pr-0.5">
          <Seg kind={near} delay={start} />
          {lane.device && <Node kind={near} label={lane.device} delay={start + 0.35} />}
          {lane.device && <Seg kind={near} delay={start + 0.5} />}
        </div>
        <div className={`relative flex h-full items-center gap-1.5 border-l-2 border-dashed border-[#98A2B3] ${lane.gate ? "pl-9 sm:pl-10" : "pl-0.5"}`}>
          {lane.gate && (
            <span className="sb-pop absolute left-0 z-10 -translate-x-1/2 rounded-full border border-[#B45309] bg-white px-1.5 py-0.5 text-xs font-semibold whitespace-nowrap text-[#7A3A05] sm:px-2" style={at(start + 0.85)}>
              {lane.gate}
            </span>
          )}
          {lane.outside && <Seg kind={lane.gate ? "cloud" : kind} dashed={lane.exception} delay={start + (lane.gate ? 1.3 : 0.4)} />}
          {lane.outside && <Node kind={lane.gate ? "cloud" : kind} label={lane.outside} delay={start + (lane.gate ? 1.65 : 0.75)} />}
        </div>
      </div>
      <p className="text-sm leading-relaxed text-[#475467]">{lane.detail}</p>
    </li>
  );
}

export function RouteFigure() {
  const starts = [0.3, 1.3, 3.2];
  return (
    <figure aria-labelledby="sb-routes-caption" className="m-0 rounded-2xl border border-[#E4E7EC] bg-white p-4 shadow-[0_12px_32px_-12px_rgba(16,24,40,0.14)] sm:p-7">
      <div aria-hidden="true" className={`grid pb-4 text-xs font-semibold text-[#344054] ${SPLIT}`}>
        <span>{ROUTES.here}</span>
        <span className="border-l-2 border-dashed border-[#98A2B3] pl-3">{ROUTES.there}</span>
      </div>
      <ol className="m-0 flex list-none flex-col gap-6 p-0">
        {ROUTES.lanes.map((lane, i) => (
          <Lane key={lane.what} lane={lane} start={starts[i] ?? 0} />
        ))}
      </ol>
      <figcaption id="sb-routes-caption" className="mt-6 border-t border-[#E4E7EC] pt-4 text-sm font-medium text-[#344054]">
        {ROUTES.caption} <span className="text-[#475467]">The dashed line is the {ROUTES.edge.toLowerCase()}.</span>
      </figcaption>
    </figure>
  );
}
