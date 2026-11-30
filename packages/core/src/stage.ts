// Where a bill stands, computed by code from official actions. Never from a model.
// reached: 0 Introduced, 1 Committee, 2 First chamber, 3 Second chamber, 4 Became law.

import type { BillAction, BillRecord } from "./record";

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

export interface ActionLevel {
  /** The stage this one action marks, or null when it marks none. */
  level: Reached | null;
  outcome: StageResult["outcome"];
}

const higher = (a: Reached | null, b: Reached | null): Reached | null => (a === null ? b : b === null ? a : a > b ? a : b);
const NONE: ActionLevel = { level: null, outcome: null };

function federalLevel(r: BillRecord, a: BillAction): ActionLevel {
  const originIsSenate = r.originChamber === "Senate";
  const chamberPassed = (chamber: "house" | "senate"): Reached => ((chamber === "senate") === originIsSenate ? 2 : 3);
  const code = a.code ?? "";
  if (COMMITTEE_CODES.has(code)) return { level: 1, outcome: null };
  if (HOUSE_PASSED.has(code)) return { level: chamberPassed("house"), outcome: null };
  if (SENATE_PASSED.has(code)) return { level: chamberPassed("senate"), outcome: null };
  if (PRESENTED.has(code)) return { level: 3, outcome: null };
  if (LAW_CODES.has(code)) return { level: 4, outcome: "law" };
  if (a.code) return NONE;
  // Uncoded: the first matching phrase decides, as before.
  let found: ActionLevel = NONE;
  for (const [pattern, kind] of PHRASES) {
    if (!pattern.test(a.text)) continue;
    const next: ActionLevel =
      kind === "committee" ? { level: 1, outcome: null }
      : kind === "house" || kind === "senate" ? { level: chamberPassed(kind), outcome: null }
      : kind === "presented" ? { level: 3, outcome: null }
      : kind === "law" ? { level: 4, outcome: "law" }
      : { level: null, outcome: "vetoed" };
    found = { level: higher(found.level, next.level), outcome: pickOutcome(found.outcome, next.outcome) };
  }
  return found;
}

function wisconsinLevel(r: BillRecord, a: BillAction): ActionLevel {
  const c = new Set(a.classification);
  const law = c.has("executive-signature") || c.has("became-law");
  const levels: Array<Reached | null> = [
    c.has("referral-committee") || c.has("committee-passage") || c.has("committee-passage-favorable") ? 1 : null,
    c.has("passage") ? (a.chamber && r.originChamber && a.chamber !== r.originChamber ? 3 : 2) : null,
    law ? 4 : null,
  ];
  const level = levels.reduce(higher, null);
  return { level, outcome: law ? "law" : c.has("executive-veto") ? "vetoed" : c.has("failure") ? "failed" : null };
}

const OUTCOME_RANK = { law: 3, vetoed: 2, failed: 1 } as const;

// Law beats veto, veto beats failure, whatever the order of the actions.
function pickOutcome(a: StageResult["outcome"], b: StageResult["outcome"]): StageResult["outcome"] {
  if (a === null) return b;
  if (b === null) return a;
  return OUTCOME_RANK[b] > OUTCOME_RANK[a] ? b : a;
}

/** What one official action marks. The stage label and the stage dates both read this, so they cannot disagree. */
export function actionLevel(r: BillRecord, a: BillAction): ActionLevel {
  return r.jurisdiction === "us" ? federalLevel(r, a) : wisconsinLevel(r, a);
}

export function stageFromRecord(r: BillRecord): StageResult {
  let reached: Reached = 0;
  let outcome: StageResult["outcome"] = null;
  for (const a of r.actions) {
    const m = actionLevel(r, a);
    if (m.level !== null && m.level > reached) reached = m.level;
    outcome = pickOutcome(outcome, m.outcome);
  }
  if (r.jurisdiction === "us" && r.lawNumber) return { reached: 4, outcome: "law" };
  return { reached, outcome };
}
