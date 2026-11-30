import { longDate, stageDates, stageNames, type BillRecord, type StageDates, type StageResult } from "@sidebar/core";

const NO_DATE = "Date not in the record";
const NOT_YET = "Not yet";

const EXPLAINERS = [
  (_first: string) => "A member files the bill and it gets a number.",
  (_first: string) => "A committee studies it and votes to send it on.",
  (first: string) => `The full ${first} debates and votes.`,
  (_first: string) => "The other chamber repeats the process.",
  (_first: string) => "Signed into law or vetoed.",
];

function stages(r: BillRecord): { name: string; what: string }[] {
  const first = r.originChamber ?? (r.jurisdiction === "us" ? "House" : "Assembly");
  return stageNames(r).map((name, i) => ({ name, what: EXPLAINERS[i]!(first) }));
}

/** The line under a stage name. Reached: its own action's date, or an honest gap (never a borrowed date). The next stage: "Not yet", unless the bill ended. */
export function stageDateText(i: number, stage: StageResult, dates: StageDates, sessionEnded: boolean): string {
  if (i <= stage.reached) {
    const on = dates.reachedOn[i];
    return on ? longDate(on) : NO_DATE;
  }
  return i === stage.reached + 1 && stage.outcome === null && !sessionEnded ? NOT_YET : "";
}

// Five stages, completed ones filled. Text carries the meaning; the bar only repeats it.
export function Timeline({ record, stage }: { record: BillRecord; stage: StageResult }) {
  const dates = stageDates(record);
  const outcomeWord = stage.outcome === "law" ? "Became law" : stage.outcome === "vetoed" ? "Vetoed" : stage.outcome === "failed" ? "Did not pass" : null;
  const outcomeText = outcomeWord && (dates.outcomeOn ? `${outcomeWord}, ${longDate(dates.outcomeOn)}` : outcomeWord);
  return (
    <section aria-label="Where it stands" className="flex flex-col gap-3.5 rounded-xl border border-[#E4E7EC] bg-white px-6 py-5">
      <h2 className="text-[15px] font-semibold">Where it stands</h2>
      <ol className="grid min-w-0 grid-cols-1 gap-3 sm:grid-cols-5">
        {stages(record).map((s, i) => {
          const done = i <= stage.reached;
          return (
            <li key={s.name} className="flex min-w-0 flex-col gap-2">
              <span aria-hidden="true" className={`h-1.5 rounded-[3px] ${done ? "bg-[#1F4FD8]" : "bg-[#D0D5DD]"}`} />
              <span className={`text-sm font-semibold ${done ? "text-[#101828]" : "text-[#475467]"}`}>
                {s.name}
                <span className="sr-only">{done ? " (done)" : " (not yet)"}</span>
              </span>
              <span data-stage-date className="min-h-[18px] text-xs text-[#475467]">{stageDateText(i, stage, dates, record.sessionEnded)}</span>
              <span className="text-xs leading-[1.45] text-[#475467]">{s.what}</span>
            </li>
          );
        })}
      </ol>
      {(outcomeText || record.sessionEnded) && (
        <p className="text-sm font-medium">{[outcomeText, record.sessionEnded && stage.outcome === null ? "Session ended" : null].filter(Boolean).join(" · ")}</p>
      )}
      <p className="border-t border-[#F0F2F5] pt-3 text-sm text-[#344054]">
        <span className="text-[#475467]">Latest action{record.latestAction ? `, ${longDate(record.latestAction.date)}` : ""}: </span>
        {record.latestAction?.text ?? "Not listed in the official record"}{" "}
        <a href={record.officialUrl} target="_blank" rel="noreferrer" className="text-[#1F4FD8] underline">Official record</a>
      </p>
    </section>
  );
}
