# Batch the On-Device Bill Checks Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A story's bill numbers are checked on the device in one question per step, not one question per bill, so a five-bill story reads in about 10–12 s instead of 30.7 s with the same cards.

**Architecture:** Two new private-door functions replace the one-bill ones: `checkCandidates` (one ask for every number found) and `checkTitleFits` (one vote across every bill looked up, the same per-bill vote as `judgeRelatedMany`). The pipeline becomes phased: check all numbers, look up every confirmed bill one at a time, vote on all title fits at once, then one more batched vote for any older-session retries. Gates (placeholder, named Act, strict shared keyword, plausible Congress) stay per bill and unchanged.

**Tech Stack:** TypeScript, Firebase AI Logic `firebase/ai` 3.1.0 (`ONLY_ON_DEVICE`), Chrome Prompt API, Vitest.

**Spec:** Measurements in `.superpowers/sdd/HANDOFF-2026-11-28.md` (2026-11-29 12:15 CST entry) and decision 013 (`docs/decisions/013-judge-related-bills-together.md`), whose pattern this follows. No separate spec doc; the goal and gates below are the spec.

## Global Constraints

- CLAUDE.md rules 1–7 hold. Both functions live in `packages/ai/src/private.ts` and use only ONLY_ON_DEVICE models through `runOnDevice` (guard + ledger row per ask).
- Rule 4: the model never supplies facts; every bill still resolves through `lookupBill`, and code writes every reason.
- A miss is acceptable; a wrong card is not. No majority on a title fit counts as "unsure" (not shown).
- Model input limit measured 2026-11-29: 9,216 tokens; a 600-char snippet ≈ 181 tokens. Worst case (10 candidates, 10 title items with 600-char summaries) ≈ 4,200 tokens.
- Gate: bill-number read ≤ 15 s (B1, B2, A1–A5); no card change against `.superpowers/sdd/2026-11-28-on-device-voting-showcase/out-2026-11-29b.json` on the 25-read accuracy set.
- Ledger task names keep the "(ask N of up to 3, answers rotated)" form so the timing harness and the panel read the same way.

## Review Focus

1. **Answers that skip or garble one item** in a list answer (missing key, bad enum): that item alone becomes "not a bill" / "unsure", the others keep their answers.
2. **A story with one bill**: the list has one item and the result equals today's single-bill behaviour (one ask for the candidate, 2–3 asks for the fit).
3. **Older-session retry**: a bill that does not fit in the assumed session is retried in the previous one with the strict shared-keyword gate, in a second batched vote that contains only the retried bills.
4. **Lookup errors mixed with fits**: one bill's lookup fails (`lookup-error` card) while others are voted; order of cards follows the order bills appear in the story.
5. **Many numbers (10)**: one candidate ask, no input-quota error.

---

### Task 1: `checkCandidates` — one ask for every number in the story

**Files:**
- Modify: `packages/ai/src/private.ts` (replace `checkCandidate`), `packages/ai/src/index.ts` (export), `packages/ai/src/config.ts` (`promptCheckCandidate` worded for a numbered list)
- Test: `packages/ai/test/doors.test.ts`

**Interfaces:**
- Produces: `checkCandidates(input: { items: { raw: string; snippet: string }[]; dateline?: string; headline?: string }): Promise<CandidateCheck[]>` — same length and order as `items`; `CandidateCheck` unchanged.

- [ ] **Step 1: Write the failing tests** (replace the `checkCandidate` tests)
  - `checkCandidates asks once for every reference and keeps the order`: `respond({ ref1: {isBill:true, jurisdiction:"US", congressOrSession:118}, ref2: {isBill:false, jurisdiction:"unclear"} })`; expect `[{isBill:true,jurisdiction:"US",congressOrSession:118},{isBill:false,jurisdiction:"unclear",congressOrSession:null}]`, `generateContent` called once, prompt contains `"REFERENCE 1: H.R. 2"` and `"REFERENCE 2: S. 5"` and each snippet once, headline and dateline once.
  - `a garbled answer for one reference makes only that one "not a bill"`: `ref1` valid, `ref2: {isBill:"yes"}` → second is `{isBill:false,jurisdiction:"unclear",congressOrSession:null}`, first kept.
  - `an empty list sends nothing`: `[]`, `generateContent` not called.
  - Keep the existing privacy assertions (ledger row `on-device`, `private`) on the first test.
- [ ] **Step 2: Run** `npx vitest run packages/ai/test/doors.test.ts` — Expected: the new tests FAIL (`checkCandidates is not a function`).
- [ ] **Step 3: Implement** in `private.ts`: model per call via `onDeviceModel` with `Schema.object({ properties: { ref1..refN: <today's candidate object schema> } })`; prompt = `promptCheckCandidate` + optional `HEADLINE` + `DATELINE` once + per item `REFERENCE k: raw\nSENTENCES k:\nsnippet`; parse each `refK` with today's validation; task `"Check bill numbers in context"`. Delete `checkCandidate` and `candidateModel`.
- [ ] **Step 4: Run** the same command — Expected: PASS.
- [ ] **Step 5: Commit** `feat: check every bill number in a story in one on-device ask`

### Task 2: `checkTitleFits` — one vote across every bill looked up

**Files:**
- Modify: `packages/ai/src/private.ts` (replace `checkTitleFit`; extract the per-item vote loop of `judgeRelatedMany` into `voteMany` and use it from both), `packages/ai/src/index.ts`, `packages/ai/src/config.ts` (`promptTitleFit` worded for numbered items)
- Test: `packages/ai/test/doors.test.ts`

**Interfaces:**
- Produces: `checkTitleFits(items: { snippet: string; officialTitle: string; officialSummary?: string | null }[]): Promise<{ fit: TitleFit; votes: Votes }[]>`.
- Internal: `voteMany<L extends string>(labels: readonly L[], count: number, buildPrompt: (open: number[], order: readonly L[]) => string, task: string): Promise<{ label: L | null; votes: Votes }[]>` — keys `item1..itemN` for the open items; settled/tally rules exactly as `judgeRelatedMany` today. `judgeRelatedMany` keeps its signature and tests.

- [ ] **Step 1: Write the failing tests** (replace the `checkTitleFit` tests)
  - `checkTitleFits settles every bill in two asks when both agree`: two items, answers `{item1:"fits",item2:"does not fit"}` twice → `[{fit:"fits",votes:{agree:2,asked:2}},{fit:"does not fit",votes:{agree:2,asked:2}}]`; 2 calls; prompt contains `"ITEM 1"`, both official titles, `"OFFICIAL SUMMARY (start)"` only for the item that has one, summary cut to 600 chars.
  - `checkTitleFits asks a third time only about the unsettled bill, and no majority is "unsure"`: item2 answers `fits` then `does not fit` then `unsure` → item2 `{fit:"unsure",votes:{agree:1,asked:3}}`; third prompt has only item2's title.
  - `judgeRelatedMany` tests still pass unchanged (shared `voteMany`).
- [ ] **Step 2: Run** `npx vitest run packages/ai/test/doors.test.ts` — Expected: new tests FAIL.
- [ ] **Step 3: Implement** `voteMany`, `checkTitleFits` (task `"Check the official titles fit"`), and move `judgeRelatedMany` onto `voteMany`. Delete `checkTitleFit` and the single-item `vote`.
- [ ] **Step 4: Run** `npm test` — Expected: all pass except pipeline tests that still use the old deps (fixed in Task 3). `npm run typecheck` will flag `App.tsx`/`pipeline.ts` until Task 3.
- [ ] **Step 5: Commit** `feat: one on-device title-fit vote across all of a story's bills`

### Task 3: Phased pipeline

**Files:**
- Modify: `apps/extension/src/panel/pipeline.ts` (`PipelineDeps`, `attempt` → phases), `apps/extension/src/panel/App.tsx` (wire new deps)
- Test: `apps/extension/test/pipeline.test.ts`, `apps/extension/test/pipeline.wi.test.ts`

**Interfaces:**
- Consumes: `checkCandidates`, `checkTitleFits` (Tasks 1–2).
- Produces: `PipelineDeps = { checkCandidates; checkTitleFits; lookupBill; online; now }`; `runPipeline` signature and `PipelineResult` unchanged.

- [ ] **Step 1: Update the fakes, then write the new tests**
  - Test fakes: `checkCandidates` maps each item through today's per-item fake; `checkTitleFits` maps each item through today's per-item fake. Every existing pipeline test must pass unchanged in its assertions.
  - `checks every number in one call and every fit in one call`: story with H.R. 2 and S. 5 (both fit) → `checkCandidates` called once with 2 items; `checkTitleFits` called once with 2 items; cards in story order.
  - `retries only the bills that did not fit, in one more call, with the strict gate`: two assumed-session bills, the first fits, the second does not → `checkTitleFits` called twice, the second time with only the second bill's older-session record; strict shared-keyword gate still drops a retry with no shared topic word (B3 case already covered—keep it passing).
  - `keeps a lookup error in its place among the cards`: three bills, the middle lookup throws a non-not-found error → `[card, lookup-error, card]`, and `checkTitleFits` gets only the two that resolved.
- [ ] **Step 2: Run** `npx vitest run apps/extension/test/pipeline.test.ts apps/extension/test/pipeline.wi.test.ts` — Expected: FAIL on the deps shape.
- [ ] **Step 3: Implement** the phases in `runPipeline`: (1) `checkCandidates` once; (2) for each confirmed, in order, `lookupBill` in the first session (sequential: keeps Open States bursts small); apply placeholder and named-Act gates; (3) `checkTitleFits` once for all that passed; (4) for each `no-fit` with an assumed session, look up the previous session, gates, then one `checkTitleFits` for those, then the strict shared-keyword gate; (5) build cards in candidate order. Wire `App.tsx`.
- [ ] **Step 4: Run** `npm test && npm run typecheck && (cd apps/extension && npm run build)` — Expected: all pass, no type errors, build succeeds.
- [ ] **Step 5: Commit** `perf: phased read pipeline — one candidate ask and one fit vote per story`

### Task 4: Verify in Chrome and record the decision

**Files:**
- Create: `docs/decisions/014-batch-bill-checks.md` (decision format from the global rules; "What actually happened" left blank)
- Modify: `.superpowers/sdd/HANDOFF-2026-11-28.md` (results)

- [ ] **Step 1:** Reload the extension, open the panel in its own window, run `.superpowers/sdd/2026-11-28-on-device-voting-showcase/batch-all.js` (25 reads) and save to `out-2026-11-29c.json`. Expected: every story's cards equal `out-2026-11-29b.json`.
- [ ] **Step 2:** Run `.superpowers/sdd/2026-11-28-card-additions/time-wi.js` and `time-run.js`. Expected: B1, B2, A1–A5 each ≤ 15 s; per-step entries show one "Check bill numbers in context" ask and 2–3 "Check the official titles fit" asks per read.
- [ ] **Step 3:** If any card changes, stop and report the story, the old and new cards, and the snippets — do not tune prompts to force a match.
- [ ] **Step 4:** Write decision 014, update the handoff, commit `docs: decision 014 batch bill checks`.
