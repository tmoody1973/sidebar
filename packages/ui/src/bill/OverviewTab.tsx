import type { BillRecord, StageResult } from "@sidebar/core";
import { SummaryBlock, type CloudOption } from "./SummaryBlock";
import { Timeline } from "./Timeline";

export type Summarize = Parameters<typeof SummaryBlock>[0]["summarize"];

export function OverviewTab({ record, stage, summarize, cloud }: { record: BillRecord; stage: StageResult; summarize: Summarize; cloud?: CloudOption }) {
  return (
    <div className="flex flex-col gap-5">
      <Timeline record={record} stage={stage} />
      <SummaryBlock text={record.summaryText} officialUrl={record.officialUrl} summarize={summarize} label={record.displayNumber} cloud={cloud} />
    </div>
  );
}
