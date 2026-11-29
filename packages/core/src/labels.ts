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

// "Jul 4, 2025"; never "Invalid Date".
export function longDate(iso: string | null): string {
  if (!iso || !/^\d{4}-\d{2}-\d{2}/.test(iso)) return "Not listed";
  const d = new Date(`${iso.slice(0, 10)}T12:00:00Z`);
  return Number.isNaN(d.getTime()) ? "Not listed" : d.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });
}

// Links from upstream records are shown only if they are https.
export function safeUrl(url: string, fallback: string): string {
  try {
    return new URL(url).protocol === "https:" ? url : fallback;
  } catch {
    return fallback;
  }
}

/** How many rotated on-device asks agreed on a decision, out of how many were asked (2 of 2, 2 of 3). */
export interface Votes {
  agree: number;
  asked: number;
}


// Counted, not estimated: Chrome's Prompt API gives no probabilities, so the panel reports agreement only.
export function agreementLabel(v: Votes): string {
  return `Checked on your device: ${v.agree} of ${v.asked} checks agreed (answer order rotated).`;
}
