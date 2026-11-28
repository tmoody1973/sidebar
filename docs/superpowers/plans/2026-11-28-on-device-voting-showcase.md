# On-device voting, made visible and measured — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Show judges, on screen and in numbers, that Sidebar turns Gemini Nano into a decision model: every match a reader sees, including related bills for stories with no bill number, was checked several times on the device with the answer order rotated, and the panel says how many checks agreed and how many official bills it checked.

**Architecture:** `vote()` in `packages/ai/src/private.ts` (commit `bd009cd`) asks twice with rotated answer order and breaks splits with a third ask. It already guards two decisions: the title check that admits a bill-number card, and the per-bill judgment that admits a related bill (`judgeRelated`, commit `485706f`). This plan makes `vote()` return its agreement, uses agreement to order related bills, shows the agreement and the "checked N bills" count on screen, names each ask in the privacy ledger, measures both paths on the article set, and documents the method.

**Tech Stack:** Firebase AI Logic `firebase` 13.4.0 (ONLY_ON_DEVICE, `responseConstraint` enums), React 19, HeroUI v3, Vitest 5.

**Spec:** This conversation's approved approach (rotate, don't shuffle; ask twice, third ask only on a split; 2 of 2 = strong, 2 of 3 = majority, no majority = "no"); the related-bills design in `apps/extension/src/panel/related.ts` (code shortlists, Nano judges each bill, code writes reasons); `docs/superpowers/specs/2026-11-28-sidebar-must-have-design.md` for UX and privacy rules; `CLAUDE.md` hard rules.

## How voting works in each path (what this plan builds on)

| | Bill-number card | Related bill (no number in the story) |
|---|---|---|
| What anchors the match | The number and the official record | Nothing but the on-device judgment |
| Question Nano votes on | Does the official record describe the bill these sentences describe? `fits / does not fit / unsure` | Is this bill the same specific policy the story describes? `same policy / same broad area only / different` |
| Shown when | Majority `fits` | Majority `same policy` → "Same policy"; majority `same broad area only` → "Same subject area" |
| No majority | No card (`unsure`) | Not shown (`different`) |
| Bills judged per story | Each candidate number (1–2 sessions) | At most 4, shortlisted by code |
| Why bill order cannot bias it | One record per question | One bill per question; label order rotated |

Decided here: answers are not averaged across levels. `same policy / same broad area / different` all disagreeing is "no majority" and shows nothing, even though the labels are ordered. A median rule would show "Same subject area" on total disagreement; disagreement should cost a card, not create one.

## Global Constraints

- Every model call stays ONLY_ON_DEVICE through `firebase/ai` (rule 1, rule 2). No new SDK, no cloud model.
- No probabilities or percentages on screen: Chrome's Prompt API exposes none. Copy says "checks agreed", never "confidence" or "%".
- No majority → title check `unsure`, related judgment `different`: a miss, never a card.
- Related-bill reasons stay code-written from facts (sponsor named in the story, shared title words). The model never writes card text.
- Neutral copy (rule 7). One source badge per card; the agreement line is text, not a badge.
- Every ask writes its own ledger row (rule 5).
- Feature freeze Sunday 2026-11-29 evening.

## Review Focus

- One ask returns malformed JSON, or all three disagree → no bill card and no related pick (Task 1).
- Search returns bills but every one is judged `different` → the panel says it checked N official bills and none clearly matched, not a bare "nothing found" (Task 3).
- Story about another state, or no clear legislature → nothing searched, and the panel says so instead of implying it searched (Task 3).
- Many bill numbers (B2 has 5) or four related judgments → warm time ≤ 15 s for bill-number stories and ≤ 20 s for related stories (Task 4 gate; Task 5 only if it fails).
- Model unloaded mid-vote → `OnDeviceUnavailableError` propagates and the panel shows the model state, not a half result (Task 1).

---

### Task 1: `vote()` reports agreement; ledger names each ask

**Files:**
- Modify: `packages/ai/src/private.ts` (`vote`, `checkTitleFit`, `judgeRelated`), `packages/ai/src/index.ts`
- Modify: `apps/extension/src/panel/pipeline.ts` (`PipelineDeps.checkTitleFit`, `CardResult`), `apps/extension/src/panel/related.ts` (`RelatedDeps.judgeRelated`, `RelatedPick`)
- Test: `packages/ai/test/doors.test.ts`, `apps/extension/test/pipeline.test.ts`, `apps/extension/test/related.test.ts`

**Interfaces:**
- Produces: `export interface Votes { agree: number; asked: number }` in `packages/core/src/labels.ts`, re-exported by `@sidebar/ai`.
- Produces: `checkTitleFit(input) => Promise<{ fit: TitleFit; votes: Votes }>`; `judgeRelated(input) => Promise<{ judgment: RelatedJudgment; votes: Votes }>`.
- Produces: the card variant of `CardResult` gains `votes: Votes`; `RelatedPick` gains `votes: Votes`.
- Ledger task per ask: `"Check the official title fits (ask 1 of up to 3, answers rotated)"`; same pattern for `"Judge a related bill"`.

- [ ] **Step 1: Write the failing tests** in `doors.test.ts`:
  - answers fits, fits → `{ fit: "fits", votes: { agree: 2, asked: 2 } }`
  - fits, unsure, fits → `{ fit: "fits", votes: { agree: 2, asked: 3 } }`
  - fits, does not fit, `"not json"` → `{ fit: "unsure", votes: { agree: 1, asked: 3 } }`
  - after two asks, ledger tasks end `"(ask 1 of up to 3, answers rotated)"` and `"(ask 2 of up to 3, answers rotated)"`
  - `judgeRelated` with same policy, same broad area only, different → `{ judgment: "different", votes: { agree: 1, asked: 3 } }`
  - `setLanguageModel("downloadable")` after the first ask → `checkTitleFit` rejects with `OnDeviceUnavailableError`
  In `pipeline.test.ts`: a fitting card carries the mocked `votes`. In `related.test.ts`: each pick carries its `votes`.
- [ ] **Step 2: Run** `pnpm vitest run packages/ai apps/extension` — the new tests FAIL.
- [ ] **Step 3: Implement.** `vote()` returns `{ label: L | null; agree: number; asked: number }` (`agree` = size of the winning group, 1 with no majority). Callers map `null` as today. Update existing mocks to the new return shapes.
- [ ] **Step 4: Run** `pnpm test && pnpm typecheck` — PASS, exit 0.
- [ ] **Step 5: Commit** `feat: votes report how many on-device checks agreed`.

### Task 2: Show agreement on both card types

**Files:**
- Modify: `packages/core/src/labels.ts` (add `agreementLabel`), `apps/extension/src/panel/BillCard.tsx`, `apps/extension/src/panel/RelatedBills.tsx`
- Test: `packages/core/test/labels.test.ts`

**Interfaces:**
- Consumes: `Votes`, `CardResult.votes`, `RelatedPick.votes` (Task 1).
- Produces: `agreementLabel(v: Votes): string` — `{2,2}` → `"Checked on your device: 2 of 2 checks agreed (answer order rotated)."`; `{2,3}` → `"Checked on your device: 2 of 3 checks agreed (answer order rotated)."`

- [ ] **Step 1: Failing test** for both strings, and that neither contains `%` or `confiden`.
- [ ] **Step 2: Run** `pnpm vitest run packages/core/test/labels.test.ts` — FAIL.
- [ ] **Step 3: Implement**; render as `<p className="text-xs text-[#475467]">` inside each card body, under the summary (bill card) or the "Related because" line (related card), so screen readers read it with the card.
- [ ] **Step 4: Run** `pnpm test && pnpm typecheck && pnpm -F extension build` — PASS.
- [ ] **Step 5: Commit** `feat: cards say how many on-device checks agreed`.

### Task 3: Related bills — order by agreement, and show the work

**Files:**
- Modify: `apps/extension/src/panel/related.ts`, `apps/extension/src/panel/RelatedBills.tsx`, `apps/extension/src/panel/App.tsx` (`Results`)
- Test: `apps/extension/test/related.test.ts`

**Interfaces:**
- Consumes: `judgeRelated` returning `{ judgment, votes }` (Task 1).
- Produces: `RelatedResult = { state: "related"; picks: RelatedPick[]; judged: number } | { state: "none"; reason: "not-searched" | "nothing-found" | "none-matched"; judged: number } | { state: "error" }`.
  - `not-searched`: jurisdiction other state or unclear, or no topics (nothing sent).
  - `nothing-found`: search returned no bill, or none shared a topic word / named sponsor (`judged: 0`).
  - `none-matched`: `judged ≥ 1`, every bill judged `different`.
- Ordering: `match` ("same policy" first), then agreement (2 of 2 before 2 of 3), then the code score.

- [ ] **Step 1: Failing tests** in `related.test.ts`:
  - two "same area" picks, one `{2,2}` and one `{2,3}` with equal code score → the `{2,2}` pick comes first
  - E1 fixture → `{ state: "related", judged: 3, picks: [...] }` (the naming bill is judged and dropped; the crypto bill is never judged)
  - all judged `different` → `{ state: "none", reason: "none-matched", judged: 3 }`
  - search returns `[]` → `{ state: "none", reason: "nothing-found", judged: 0 }`
  - jurisdiction "other state" → `{ state: "none", reason: "not-searched", judged: 0 }` and `searchRelated` not called
- [ ] **Step 2: Run** `pnpm vitest run apps/extension/test/related.test.ts` — FAIL.
- [ ] **Step 3: Implement** the result shape and ordering. Copy in `Results` / `RelatedBills`:
  - related, under the heading: `"Sidebar checked {judged} official bills on your device. Showing {n} that share this story's subject."` ("bill" when {judged} is 1)
  - `none-matched`: title "No pending legislation found for this story", body `"Sidebar checked {judged} official bills on your device. None clearly matched this story's subject."`
  - `nothing-found`: same title, body `"The official records returned no bill on this story's subject."`
  - `not-searched`: same title, body `"Sidebar could not tell which legislature this story is about, so it searched nothing."`
- [ ] **Step 4: Run** `pnpm test && pnpm typecheck && pnpm -F extension build` — PASS.
- [ ] **Step 5: Commit** `feat: related bills ordered by on-device agreement; panel shows how many bills it checked`.

### Task 4: Measure both paths on the article set

**Files:**
- Modify: `.superpowers/sdd/2026-11-28-sidebar-must-have/run-article.js` (git-ignored) to also return: each card's agreement line, the "checked N" line, and counts of ledger rows containing `ask 1 of`, `ask 3 of`, and `Search for related bills`.
- Create: `docs/qa/voting-eval.md`
- Modify: `docs/qa/article-tests.md` (Result column)

- [ ] **Step 1:** Reload the extension in Tarik's Chrome, warm the model on one article, then run A1–A5, B1–B5, C1–C7, D1–D2 once each (tab URL confirmed per run).
- [ ] **Step 2:** Run E1 and E2 three times each. Record separately: retrieval (did the search words find a bill a careful reader would call related?) and selection (which found bills were shown, with what label and agreement). This is the "measure finding and choosing separately" check.
- [ ] **Step 3:** Record per article in `voting-eval.md`: cards (correct / missed / wrong), decisions (`ask 1` rows), tie-breaks (`ask 3` rows), seconds.
- [ ] **Step 4:** Write the summary line, from counted rows only: "N on-device decisions across M articles; S needed a tie-break because the first two answers disagreed; W wrong cards." Add the related line: "For stories with no bill number, Sidebar checked B official bills on the device and showed P."
- [ ] **Step 5:** Gates: zero wrong cards (if any, stop and fix before Task 6). Warm median ≤ 15 s for bill-number stories and ≤ 20 s for related stories; if either fails, do Task 5.
- [ ] **Step 6: Commit** `docs: voting evaluation on the article set`.

### Task 5 (only if Task 4's time gate fails): Ask 1 and 2 at the same time

**Files:** Modify `packages/ai/src/private.ts` (`vote`); Test `packages/ai/test/doors.test.ts`.

- [ ] **Step 1:** In Chrome, time two prompts run one after the other vs `Promise.all`. If parallel is not at least 30% faster, stop and record the result in the plan ledger.
- [ ] **Step 2: Failing test:** asks 1 and 2 are both issued before either resolves; a split still issues ask 3 after them.
- [ ] **Step 3:** Implement with `Promise.all` for asks 1–2; ask 3 unchanged.
- [ ] **Step 4:** `pnpm test && pnpm typecheck`; re-time B2 and E1 in Chrome.
- [ ] **Step 5: Commit** `perf: first two on-device asks run together`.

### Task 6: Explain it — README, decision 010, learning log, demo beat

**Files:**
- Modify: `README.md` — section "How Sidebar makes decisions on your device": the two-path table from this plan, the three rules (rotate answer order; two agreeing asks settle it, a split gets a third; no majority shows nothing), the Task 4 summary lines, and rows in "Where Firebase AI Logic runs" for `findIssues`, `judgeRelated` and `checkTitleFit` (voting, ONLY_ON_DEVICE).
- Create: `docs/decisions/010-on-device-voting.md` (house format; options: single ask / rotated vote / cloud decision model such as Gemini Decision 1, rejected under rules 1 and 2; credit AnyJev L0 and "Beyond Text Generation"; "What actually happened" blank).
- Modify: `docs/LEARNING-LOG.md` — dated entry: expected one ask was enough; Chrome tests showed answers wobble (AB 722 found in 2 of 3 runs; old title wording 4 of 6) and the single ranking call invented a reason for E1; now believe disagreement should cost a card, and card text should come from code. "In my words" blank.
- Modify: Devpost demo notes — one beat on a related-bills story: point at "Sidebar checked 4 official bills on your device", the "Same subject area" label, "2 of 2 checks agreed", then open the ledger to show every ask stayed on the device and only search words and member IDs left it.

- [ ] **Step 1:** Write the four docs; every number comes from `voting-eval.md`.
- [ ] **Step 2:** `grep -n "%" README.md docs/decisions/010-on-device-voting.md` shows no percentage claims about confidence.
- [ ] **Step 3: Commit** `docs: explain on-device voting (decision 010)`.
