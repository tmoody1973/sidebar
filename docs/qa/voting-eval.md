# On-device voting: evaluation run (2026-11-28)

Every number below is counted from the run's saved results (`chrome.storage.local` → `voteEval`) and the privacy ledger rows each run wrote. One run per article (A1–D2), three runs each for E1 and E2. Real Google Chrome, Gemini Nano through Firebase AI Logic, extension build `a57037d`.

**Conditions — read before using the times.** Chrome was under heavy memory pressure during this run (it restarted three times this evening). Each on-device ask took about 5–7 seconds instead of about 1 second earlier the same day. Accuracy and agreement counts do not depend on speed; the seconds column is not representative of normal use and is not used for any claim.

## Summary

- **Bill-number stories (19 articles):** 0 wrong cards. 33 on-device decisions (title checks); every one settled in 2 agreeing asks — 0 needed a tie-break.
- **Stories with no bill number (E1, E2, three runs each):** Sidebar checked 4 official bills on the device per run. E1 showed the same card all three times — H.R. 10230, labelled "Same subject area", agreement 2 of 2, 2 of 3, 2 of 2 — with a reason written by code from facts (named sponsor, shared title word). The story's own bill is not yet in the official records. E2: no bill clearly matched (2 runs); 1 run could not finish the search while Chrome was failing.
- **Across all 25 runs:** 56 on-device decisions, 1 tie-break (the first two answers disagreed once, on E1 run 2; the third ask settled it 2 of 3).

## Per article

| id | Shown | Matches expected? | Decisions | Tie-breaks | Seconds* |
|---|---|---|---|---|---|
| A1 | H.R. 5408 | Correct | 1 | 0 | 62 |
| A2 | H.R. 7008 | Correct | 1 | 0 | 58 |
| A3 | S. 761 | Correct | 1 | 0 | 46 |
| A4 | S. 1837 | Correct | 1 | 0 | 28 |
| A5 | H.R. 1 (119th, became law) | Correct | 1 | 0 | 65 |
| B1 | AB 840, AB 722 | Correct | 2 | 0 | 56 |
| B2 | AB 38, AB 461 | 2 of 5; AB 377, AB 457, AB 226 missed | 7 | 0 | 111 |
| B3 | AB 1027 (2025–26) | AB 1027 correct; AB 180 missed | 3 | 0 | 51 |
| B4 | SB 969, AB 840 | Correct | 2 | 0 | 35 |
| B5 | AB 446 | Correct | 1 | 0 | 20 |
| C1 | No card | Correct (sports) | 0 | 0 | 31 |
| C2 | No card | Correct (sports) | 0 | 0 | 28 |
| C3 | H.R. 22 (118th) | H.R. 22 correct; H.R. 2806 missed | 4 | 0 | 89 |
| C4 | No card | Correct (California bills) | 1 | 0 | 61 |
| C5 | No card | Missed H.R. 1 | 6 | 0 | 124 |
| C6 | H.R. 4393 | Correct (Spanish story) | 1 | 0 | 24 |
| C7 | No card | Correct (recipe) | 0 | 0 | 20 |
| D1 | H.R. 5408 | Correct | 1 | 0 | 13 |
| D2 | AB 180, SB 154 | Correct | 2 | 0 | 33 |
| E1 ×3 | H.R. 10230, "Same subject area" | Honest related bill; story's bill not yet filed | 4 / 4 / 4 | 0 / 1 / 0 | 86 / 155 / 117 |
| E2 ×3 | None matched / search failed / none matched | No related bill shown | 4 / 1 / 4 | 0 | 140 / 1700 / 114 |

\* Under memory pressure; see Conditions.

## Findings from this run

1. **No-number search runs on every story without a bill number.** C1 (sports) sent "NFL player contract, sports league rule"; C4 (California) sent "AI safety rules, AI kill switch, External safety evaluators". Before Phase 2.1 these pages sent nothing. Open for Tarik: make the related search a reader's click, or teach the first on-device step to say "not about legislation".
2. **Votes rarely split.** 1 tie-break in 56 decisions. Rotated asks were consistent with each other; the earlier run-to-run wobble came from different prompts and different search words, which voting does not cover.
3. **Retrieval, not choosing, limits related bills.** E1's best match depends on which bills the search returns; the story's actual bill is not in Congress.gov or GovInfo yet.
4. **Times need a re-measure on a healthy Chrome** before the plan's speed gate (≤ 15 s bill-number, ≤ 20 s related) can be judged.
