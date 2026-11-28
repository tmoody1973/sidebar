import type { BillRecord, StageResult } from "@sidebar/core";

const shortDate = (iso: string) => new Date(`${iso}T12:00:00Z`).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });

function stages(r: BillRecord): { name: string; what: string }[] {
  const first = r.originChamber ?? (r.jurisdiction === "us" ? "House" : "Assembly");
  const second = r.jurisdiction === "us" ? (first === "Senate" ? "House" : "Senate") : first === "Senate" ? "Assembly" : "Senate";
  const signer = r.jurisdiction === "us" ? "President" : "Governor";
  return [
    { name: "Introduced", what: "A member files the bill and it gets a number." },
    { name: "Committee", what: "A committee studies it and votes to send it on." },
    { name: `${first} vote`, what: `The full ${first} debates and votes.` },
    { name: second, what: "The other chamber repeats the process." },
    { name: signer, what: "Signed into law or vetoed." },
  ];
}

// Five stages, completed ones filled. Text carries the meaning; the bar only repeats it.
export function Timeline({ record, stage }: { record: BillRecord; stage: StageResult }) {
  const outcomeText = stage.outcome === "law" ? "Became law" : stage.outcome === "vetoed" ? "Vetoed" : stage.outcome === "failed" ? "Did not pass" : null;
  return (
    <section aria-label="Where it stands" className="flex flex-col gap-4 rounded-xl border border-[#E4E7EC] bg-white px-6 py-5">
      <h2 className="text-[15px] font-semibold">Where it stands</h2>
      <ol className="grid grid-cols-1 gap-3 sm:grid-cols-5">
        {stages(record).map((s, i) => {
          const done = i <= stage.reached;
          return (
            <li key={s.name} className="flex flex-col gap-1.5">
              <span aria-hidden="true" className={`h-1.5 rounded-full ${done ? "bg-[#1F4FD8]" : "bg-[#D0D5DD]"}`} />
              <span className={`text-sm font-semibold ${done ? "text-[#101828]" : "text-[#475467]"}`}>
                {s.name}
                <span className="sr-only">{done ? " (done)" : " (not yet)"}</span>
              </span>
              <span className="text-xs leading-snug text-[#475467]">{s.what}</span>
            </li>
          );
        })}
      </ol>
      {(outcomeText || record.sessionEnded) && (
        <p className="text-sm font-medium">{[outcomeText, record.sessionEnded && stage.outcome === null ? "Session ended" : null].filter(Boolean).join(" · ")}</p>
      )}
      <p className="border-t border-[#F0F2F5] pt-3 text-sm text-[#344054]">
        <span className="text-[#475467]">Latest action{record.latestAction ? `, ${shortDate(record.latestAction.date)}` : ""}: </span>
        {record.latestAction?.text ?? "Not listed in the official record"}{" "}
        <a href={record.officialUrl} target="_blank" rel="noreferrer" className="text-[#1F4FD8] underline">Official record</a>
      </p>
    </section>
  );
}
