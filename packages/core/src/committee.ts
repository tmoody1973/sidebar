// The committee a bill was first referred to, read from the official action text.
// ponytail: a wording parse. An unusual referral phrase returns null (the card hides the row), never a wrong name.
// "Subcommittee on ..." does not match because "committee" must follow the optional prefix directly.

import type { BillAction } from "./record";

// Names keep their commas ("Health, Education, Labor, and Pensions"); the name ends at a sentence end or a known continuation.
const REFERRAL = /\breferred to (?:the )?((?:House |Senate |Joint |joint survey )?committee on .+?)(?=\.(?:\s|$)|;|\(|, and in addition|, for a period| by | pursuant|$)/i;

export function referralCommittee(actions: BillAction[]): string | null {
  let best: { date: string; name: string } | null = null;
  for (const action of actions) {
    const name = REFERRAL.exec(action.text)?.[1]?.trim();
    if (name && (best === null || action.date < best.date)) best = { date: action.date, name };
  }
  return best?.name ?? null;
}
