import type { BillRecord, StageResult } from "@sidebar/core";
import { PlannedCard } from "./PlannedCard";
import { SummaryBlock, type CloudOption } from "./SummaryBlock";
import { Timeline } from "./Timeline";

export type Summarize = Parameters<typeof SummaryBlock>[0]["summarize"];

const ASK_PLANNED = "Not built yet. You will be able to ask one question about this bill's official text. Sidebar will show exactly what it would send to the cloud and ask first.";
const ACTION_PLANNED = "Not built yet. It will show who represents you and link their official contact pages.";

// "What this means for you" is not drawn: the design hides it until a profile exists, and none does yet.
export function OverviewTab({ record, stage, summarize, cloud }: { record: BillRecord; stage: StageResult; summarize: Summarize; cloud?: CloudOption }) {
  return (
    <div className="flex flex-col gap-5">
      <Timeline record={record} stage={stage} />
      <div className="flex flex-wrap items-start gap-5">
        <div className="flex min-w-0 flex-[2_1_480px] flex-col gap-5">
          <SummaryBlock text={record.summaryText} officialUrl={record.officialUrl} summarize={summarize} label={record.displayNumber} cloud={cloud} />
          <PlannedCard title="Ask about this bill">{ASK_PLANNED}</PlannedCard>
        </div>
        <div className="flex min-w-0 flex-[1_1_300px] flex-col gap-5">
          <PlannedCard title="Take action" compact>{ACTION_PLANNED}</PlannedCard>
        </div>
      </div>
    </div>
  );
}
