// Stage bar for the bill card: five segments, text carries the meaning.

import type { BillRecord } from "./record";
import type { StageResult } from "./stage";

function chambers(r: BillRecord): { first: string; second: string } {
  const first = r.originChamber ?? (r.jurisdiction === "us" ? "House" : "Assembly");
  const second = r.jurisdiction === "us" ? (first === "Senate" ? "House" : "Senate") : first === "Senate" ? "Assembly" : "Senate";
  return { first, second };
}

export function stageNames(r: BillRecord): [string, string, string, string, string] {
  const { first, second } = chambers(r);
  return ["Introduced", "Committee", `${first} vote`, second, r.jurisdiction === "us" ? "President" : "Governor"];
}

export function stageBar(r: BillRecord, stage: StageResult): { filled: 1 | 2 | 3 | 4 | 5; total: 5; label: string } {
  const filled = (stage.reached + 1) as 1 | 2 | 3 | 4 | 5;
  const { first, second } = chambers(r);
  const known = r.originChamber !== null; // no guessed chamber: the Stage cell says "Passed one chamber" too
  const name =
    stage.outcome === "vetoed" ? "vetoed"
    : stage.outcome === "failed" ? "did not pass"
    : ["introduced", "in committee", known ? `passed the ${first}` : "passed one chamber", known ? `passed the ${second}` : "passed both chambers", "became law"][stage.reached];
  return { filled, total: 5, label: `Stage ${filled} of 5: ${name}` };
}
