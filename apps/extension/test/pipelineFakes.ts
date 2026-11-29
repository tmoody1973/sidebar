// Test helper: the pipeline asks about all of a story's bills in one call (checkCandidates, checkTitleFits).
// Tests describe the model one bill at a time; `batched` turns those one-bill fakes into the list calls, in order,
// so assertions on the one-bill fakes ("saw this summary", "never called") keep their meaning.
import type { CandidateCheck, TitleFit } from "@sidebar/ai";
import type { Votes } from "@sidebar/core";
import type { PipelineDeps } from "../src/panel/pipeline";

export type OneCandidate = (input: { raw: string; snippet: string; dateline?: string; headline?: string }) => Promise<CandidateCheck>;
export type OneFit = (input: { snippet: string; officialTitle: string; officialSummary?: string | null }) => Promise<{ fit: TitleFit; votes: Votes }>;

export function batched(one: { checkCandidate: OneCandidate; checkTitleFit: OneFit }): Pick<PipelineDeps, "checkCandidates" | "checkTitleFits"> {
  return {
    checkCandidates: async ({ items, dateline, headline }) => {
      const out: CandidateCheck[] = [];
      for (const it of items) out.push(await one.checkCandidate({ ...it, dateline, headline }));
      return out;
    },
    checkTitleFits: async (items) => {
      const out: { fit: TitleFit; votes: Votes }[] = [];
      for (const it of items) out.push(await one.checkTitleFit(it));
      return out;
    },
  };
}
