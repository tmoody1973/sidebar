// Plain words for stage and chamber. Same wording for every bill (CLAUDE.md rule 7).

import type { BillRecord } from "./record";
import type { StageResult } from "./stage";

export function ordinal(n: number): string {
  const teen = n % 100 >= 11 && n % 100 <= 13;
  const suffix = teen ? "th" : ({ 1: "st", 2: "nd", 3: "rd" } as Record<number, string>)[n % 10] ?? "th";
  return `${n}${suffix}`;
}

export function whereLabel(r: BillRecord): string {
  if (r.jurisdiction === "us") return `U.S. ${r.originChamber === "Senate" ? "Senate" : "House"} · ${ordinal(r.congressOrSession)} Congress`;
  return `Wisconsin ${r.originChamber ?? "Legislature"} · ${r.congressOrSession}–${r.congressOrSession + 1} session`;
}

export function stageLabel(r: BillRecord, s: StageResult): string {
  if (s.outcome === "law" || s.reached === 4) return "Became law";
  if (s.outcome === "vetoed") return "Vetoed";
  if (s.outcome === "failed") return "Did not pass";
  if (s.reached === 3) return "Passed both chambers";
  if (s.reached === 2) return r.originChamber ? `Passed the ${r.originChamber}` : "Passed one chamber";
  if (s.reached === 1) return r.jurisdiction === "us" ? "Reported by committee" : "In committee";
  return "Introduced";
}
