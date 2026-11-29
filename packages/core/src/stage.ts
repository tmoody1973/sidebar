// Where a bill stands, computed by code from official actions. Never from a model.
// reached: 0 Introduced, 1 Committee, 2 First chamber, 3 Second chamber, 4 Became law.

import type { BillRecord } from "./record";

export interface StageResult {
  reached: 0 | 1 | 2 | 3 | 4;
  outcome: "law" | "vetoed" | "failed" | null;
}

type Reached = StageResult["reached"];

// Library of Congress action codes (Congress.gov).
const COMMITTEE_CODES = new Set(["1010"]);
const HOUSE_PASSED = new Set(["8000"]);
const SENATE_PASSED = new Set(["17000"]);
const PRESENTED = new Set(["28000"]);
const LAW_CODES = new Set(["E30000", "E40000", "36000"]);

// For actions with no code (often Senate-sourced). Fixed phrases, matched at the start or as whole phrases.
const PHRASES: ReadonlyArray<[RegExp, "committee" | "house" | "senate" | "presented" | "law" | "vetoed"]> = [
  [/\b(Passed Senate|Passed\/agreed to in Senate)\b/i, "senate"],
  [/\b(Passed House|Passed\/agreed to in House)\b/i, "house"],
  [/\bPresented to President\b/i, "presented"],
  [/\b(Signed by President|Became Public Law)\b/i, "law"],
  [/\bVetoed by President\b/i, "vetoed"],
  [/\b(Reported by the Committee|Ordered to be Reported)\b/i, "committee"],
];

function federal(r: BillRecord): StageResult {
  let reached: Reached = 0;
  let outcome: StageResult["outcome"] = null;
  const originIsSenate = r.originChamber === "Senate";
  const raise = (n: Reached) => {
    if (n > reached) reached = n;
  };
  const chamberPassed = (chamber: "house" | "senate") => raise((chamber === "senate") === originIsSenate ? 2 : 3);

  for (const a of r.actions) {
    const code = a.code ?? "";
    if (COMMITTEE_CODES.has(code)) raise(1);
    if (HOUSE_PASSED.has(code)) chamberPassed("house");
    if (SENATE_PASSED.has(code)) chamberPassed("senate");
    if (PRESENTED.has(code)) raise(3);
    if (LAW_CODES.has(code)) {
      raise(4);
      outcome = "law";
    }
    if (a.code) continue;
    for (const [pattern, kind] of PHRASES) {
      if (!pattern.test(a.text)) continue;
      if (kind === "committee") raise(1);
      else if (kind === "house" || kind === "senate") chamberPassed(kind);
      else if (kind === "presented") raise(3);
      else if (kind === "law") {
        raise(4);
        outcome = "law";
      } else if (outcome !== "law") outcome = "vetoed";
    }
  }
  if (r.lawNumber) return { reached: 4, outcome: "law" };
  return { reached, outcome };
}

function wisconsin(r: BillRecord): StageResult {
  let reached: Reached = 0;
  let outcome: StageResult["outcome"] = null;
  const raise = (n: Reached) => {
    if (n > reached) reached = n;
  };
  for (const a of r.actions) {
    const c = new Set(a.classification);
    if (c.has("referral-committee") || c.has("committee-passage") || c.has("committee-passage-favorable")) raise(1);
    if (c.has("passage")) raise(a.chamber && r.originChamber && a.chamber !== r.originChamber ? 3 : 2);
    if (c.has("executive-signature") || c.has("became-law")) {
      raise(4);
      outcome = "law";
    }
    if (c.has("executive-veto") && outcome !== "law") outcome = "vetoed";
    if (c.has("failure") && outcome === null) outcome = "failed";
  }
  return { reached, outcome };
}

export function stageFromRecord(r: BillRecord): StageResult {
  return r.jurisdiction === "us" ? federal(r) : wisconsin(r);
}
