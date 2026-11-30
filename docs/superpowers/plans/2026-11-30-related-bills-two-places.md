# Related Bills: Two Places, Phrase by Phrase, Judged on Meaning — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A story with no bill number finds the real bills behind it: Sidebar searches the Wisconsin Legislature and Congress (two ticked checkboxes the reader can untick), searches each topic phrase on its own, and lets the model judge up to eight bills on meaning instead of discarding bills whose titles share no word with the story.

**Architecture:** Three layers change, in the order the data flows. (1) The `findIssues` ask also returns `billTerms`, the words a bill title would use. (2) The `searchRelated` Cloud Function runs one upstream search per phrase, interleaves the results, tells the client which phrases found each bill (`matched`), and keeps each phrase's results for 24 hours in a server-only Firestore collection. (3) `findRelated` in the panel calls the function once per ticked place in parallel, ranks by code without filtering, has the model judge lists of four, and reports which places were searched and which failed. The prompt gains the two checkboxes; the cloud door allows two judging calls per approval.

**Tech Stack:** TypeScript, React 19, HeroUI v3.2.8, Firebase AI Logic `firebase/ai` (`ONLY_ON_DEVICE`; `ONLY_IN_CLOUD` only under an approval), Cloud Functions for Firebase (callable), Firestore (Admin SDK), Open States v3, GovInfo search, Vitest + Testing Library.

**Spec:** `docs/decisions/022-related-bills-search-two-places-by-meaning.md` (the decision and its acceptance checks). Evidence it argues from: real requests of 2026-11-29 summarised in decision 022's "Why this came up". Designs: `mockups/PanelRelated.dc.html` (related cards: two Wisconsin bills and one federal), `mockups/States.dc.html` line 64 ("no bill in Wisconsin or Congress matches it yet"). The two checkboxes are Tarik's decision of 2026-11-29 and are not in the mockups.

## Global Constraints

- CLAUDE.md hard rules 1–7 hold. Every model call goes through `firebase/ai`; article text reaches a cloud model only through `packages/ai/src/consented.ts` under an approval.
- Rule 4: bills come only from the official sources; the model picks search words and gives one fixed-choice judgment per bill. Code writes every reason from facts.
- Names stay on the device: no search phrase (topic or bill term) that contains a named lawmaker's last name is sent; matched members go as IDs, to the `us` search only.
- Judging stays strict: answer choices rotated, two agreeing answers settle a bill, a third ask covers only unsettled bills, no majority counts as "different". A miss is acceptable; an unrelated bill on screen is not.
- A judge list holds at most 4 bills (`LIST_SIZE = 4`, the size tested in decisions 013 and 014). At most 8 bills are judged per search.
- The server accepts 1–5 keywords, each matching `/^[\p{L}\p{N}][\p{L}\p{N} '’-]{0,39}$/u`, and at most 3 member IDs (unchanged). Keys stay in Functions secrets.
- Wording is neutral: "Related because", "Check the official text". No scores, no party colours.
- Exact copy (character for character):
  - Group label `Search in`; checkbox labels `Wisconsin Legislature` and `Congress`; with none ticked `Choose at least one place to search.`
  - Loading lines: `Looking for related bills… finding this story's topic.` then `Looking for related bills… searching Wisconsin and Congress.` (or `searching Wisconsin.` / `searching Congress.`) then `Looking for related bills… checking {n} official {bill|bills} against the story.`
  - None found: `Sidebar found the topic "{topic}" but no bill in Wisconsin or Congress matches it yet.` (one place: `in Wisconsin` / `in Congress`).
  - Related intro: `This story does not cite a bill number. Sidebar checked {judged} official {bill|bills} from {Wisconsin and Congress|Wisconsin|Congress} {on your device|with the cloud model}. Showing {n} that {shares|share} this story's subject. Check the official text before relying on them.`
  - One place could not be reached, bills shown from the other: `Sidebar could not reach the records for {Congress|Wisconsin}, so this shows {Wisconsin|Congress} only.`
  - One place could not be reached, nothing to show: error card body starts `Sidebar searched {Wisconsin|Congress} but could not reach the records for {Congress|Wisconsin}, so the search is not complete.` followed by the existing closing sentence.
  - Reason when a bill shares no title word and has no named sponsor: `Sidebar's search of the official records for “{phrase}” returned this bill.`
- Controls at least 44 px tall; no clickable `div`s; one primary action per screen. HeroUI components as they come: look up `Checkbox` / `CheckboxGroup` for `@heroui/react` 3.2.8 with Context7 before using them, and say what was checked.
- No new dependencies. Immutable updates. Test first for every behaviour change.
- New model default (code default; Remote Config has no override, checked 2026-11-30): `promptFindIssues` =
  `Read this news story. topics: 2 to 3 short search phrases (1 to 3 words each) naming the policy issues it covers, in the story's own words. billTerms: 2 to 3 short phrases (1 to 4 words each) that a legislature would use in the official title of a bill on those issues. jurisdiction: 'US' if it is about the U.S. Congress or federal law, 'Wisconsin' if about the Wisconsin Legislature, 'other state' for another state, 'unclear' otherwise. lawmakers: full names of members of Congress or state legislators named in the story. For topics, jurisdiction and lawmakers use only what the story says.`

## Review Focus

1. **One place down, the other up:** the working place's bills are judged and shown with the line naming the place that failed; both attempts have ledger rows; all places down is the existing error card.
2. **The places travel with the search:** both unticked disables the button; Retry after an error searches the same places; on the cloud path the places chosen before the consent card are the ones searched after Send; a re-read of the article resets the boxes to both ticked.
3. **Names in bill terms:** a `billTerms` phrase containing a named lawmaker's last name is dropped like a topic; if every phrase was a name, nothing is sent.
4. **Thin or odd model answers:** no `billTerms` (or not an array) searches on topics alone; no topics but bill terms searches on bill terms and the "none found" sentence names the first phrase; neither sends nothing.
5. **One approval, two judging calls:** a cloud search with two lists stays inside one approval (one "article text sent"); a third judging call is refused before anything is sent; the footer and Cloud badges are unchanged.

---

### Task 1: Server — one search per phrase, `matched`, a shared phrase cache

**Files:**
- Modify: `functions/src/searchRelated.ts`, `functions/src/index.ts` (wire `searchCache`; update the "up to 4 upstream requests" comment)
- Test: `functions/test/searchRelated.test.ts`

**Interfaces:**
- Produces: `RelatedBill = { billId: string; title: string; sponsorId: string | null; matched: string[] }` — `matched` holds the request's keywords, in request order, whose search returned the bill (`[]` for a bill that came only from a member's sponsored list).
- Produces: `RelatedDeps.searchCache: { get(key: string): Promise<{ bills: RelatedBill[]; fetchedAt: number } | null>; set(key: string, value: { bills: RelatedBill[]; fetchedAt: number }): Promise<void> }`, wired in `index.ts` to the server-only collection `relatedSearch/{key}` exactly as `memberCache` is wired to `memberBills`. Key: `` `${jurisdiction}-${session or congress}-${phrase.toLowerCase()}` ``. Lifetime 24 h (reuse `MEMBER_CACHE_MS`).
- Unchanged: the callable's input `{ jurisdiction: "us" | "wi"; keywords: string[]; memberIds: string[] }`, its validation, sign-in and rate-limit checks.

- [ ] **Step 1: Write the failing tests** (replace the two GovInfo AND/OR tests; keep every other existing test passing)
  - `searches Open States once per phrase and interleaves the results`: keywords `["community solar", "data centers"]`; fake Open States returns AB 493, SB 559 for the first `q` and AB 722, AB 493 for the second. Expect two requests whose `q` are exactly the two phrases and `per_page=10`; result order `wi-2025-ab-493, wi-2025-ab-722, wi-2025-sb-559`; AB 493 has `matched: ["community solar", "data centers"]`, AB 722 `["data centers"]`.
  - `searches GovInfo once per phrase`: keywords `["data centers", "tax breaks"]`; expect two POSTs whose `query` is `collection:BILLS AND congress:119 AND ("data centers")` and `... ("tax breaks")`, `pageSize: 10`; a bill returned by both carries both phrases in `matched`; no query contains ` AND "` between phrases or ` OR `.
  - `a member's bills come first with no matched phrases`: one member ID plus one phrase; the member's bill has `matched: []` and `sponsorId` set; a bill that is in both lists appears once, keeps `sponsorId` and carries the phrase.
  - `one phrase failing does not hide the others; every search failing is "unavailable"`: first phrase rejects, second resolves → results from the second only; all reject (and no member list) → `HttpsError` `unavailable`.
  - `uses a stored phrase result for 24 hours and stores a fresh one`: cache hit younger than 24 h → no upstream request for that phrase; miss → request, then `set` with `fetchedAt` = now; older than 24 h → request again; a cache that throws on `get` or `set` never blocks the search.
  - `returns at most 20 bills`.
- [ ] **Step 2: Run** `npx vitest run functions/test/searchRelated.test.ts` — Expected: the new tests FAIL (single combined `q`; no `matched`; no `searchCache`).
- [ ] **Step 3: Implement.** `openStates(d, phrase, session)` and `govinfo(d, phrase, congress)` each take one phrase (`per_page`/`pageSize` 10) and return bills with `matched: [phrase]`. A `cached(d, key, fetch)` helper wraps both. The handler runs all phrases with `Promise.allSettled`, interleaves round-robin (first result of each phrase, then the second of each…), merges duplicates by `billId` (union of `matched` in request order; keep a non-null `sponsorId`), puts member bills first, and slices to 20. Remove the AND-then-OR code.
- [ ] **Step 4: Run** `npx vitest run functions/test` then `npm run typecheck` — Expected: PASS; no type errors.
- [ ] **Step 5: Commit** `feat(functions): related search runs one query per phrase and says which phrases found each bill`

### Task 2: Model — `billTerms` from `findIssues`; two judging calls per cloud approval

**Files:**
- Modify: `packages/ai/src/reader.ts` (`Issues`, `ISSUES_SCHEMA`, `findIssues`), `packages/ai/src/config.ts` (`promptFindIssues` default, verbatim from Global Constraints), `packages/ai/src/consented.ts` (`ALLOWANCE.related.judgeRelatedMany` 1 → 2)
- Test: `packages/ai/test/reader.test.ts`, `packages/ai/test/consented.test.ts`

**Interfaces:**
- Produces: `Issues = { topics: string[]; billTerms: string[]; jurisdiction: CandidateJurisdiction; lawmakers: Lawmaker[] }`. `topics` at most 3, `billTerms` at most 3, both cleaned by the existing `cleanTopics` rules (letters, numbers, spaces, apostrophes, hyphens; duplicates removed).
- Produces: a related approval allows `findIssues` ×1 and `judgeRelatedMany` ×2.

- [ ] **Step 1: Write the failing tests**
  - reader: `findIssues returns the story's topics and the bill-title terms`: answer `{ topics: ["ACA premiums", "health insurance costs"], billTerms: ["premium tax credit", "health insurance marketplace"], jurisdiction: "US", lawmakers: [] }` → exactly that; the schema passed to the ask has a `billTerms` array property; the prompt contains `billTerms:`.
  - reader: `missing or malformed billTerms become an empty list` (absent; a string; an array holding a number and `"x:y"`): `billTerms: []`, topics kept. `more than three of either are cut to three`.
  - consented: change the existing "a related approval allows exactly one findIssues and one judgeRelatedMany" to two judging calls, then a third refused with nothing sent and nothing written (use the file's `expectRefusedAndNothingNew`); the per-step refusal tests (read approval refuses related calls and the reverse) stay unchanged.
- [ ] **Step 2: Run** `npx vitest run packages/ai/test` — Expected: the new and changed tests FAIL.
- [ ] **Step 3: Implement** the three changes. `cleanTopics` gains a `max` parameter (3) rather than a second copy.
- [ ] **Step 4: Run** `npx vitest run packages/ai/test` and `npm run typecheck` — Expected: packages/ai PASS; typecheck reports `billTerms` missing in `apps/extension` test fakes and `cloudAllowance.test.ts` expectations (fixed in Task 3).
- [ ] **Step 5: Commit** `feat(ai): findIssues also returns bill-title terms; a related approval allows two judging calls`

### Task 3: Panel logic — two places, no word filter, lists of four

**Files:**
- Modify: `apps/extension/src/panel/related.ts`, `apps/extension/src/firebase.ts` (the `RelatedCandidate` type gains `matched: string[]`; nothing else), `apps/extension/test/pipelineFakes.ts` if it holds an `Issues` fake
- Test: `apps/extension/test/related.test.ts`, `apps/extension/test/cloudAllowance.test.ts`

**Interfaces:**
- Consumes: `Issues.billTerms` (Task 2); `matched` on each candidate (Task 1).
- Produces:
  - `export type Place = "wi" | "us"`; `export const PLACES: readonly Place[] = ["wi", "us"]`; `export const PLACE_NAME: Record<Place, string> = { wi: "Wisconsin", us: "Congress" }`.
  - `export type Stage = { step: "topics" } | { step: "searching"; places: Place[] } | { step: "judging"; count: number }`.
  - `findRelated(page: Pick<Page, "title" | "text">, deps: RelatedDeps, places: readonly Place[], onStage?: (stage: Stage) => void): Promise<RelatedResult>`.
  - `RelatedResult` = `{ state: "related"; picks: RelatedPick[]; judged: number; keywords: string[]; searched: Place[]; failed: Place[] }` | `{ state: "none"; reason: "not-searched" | "nothing-found" | "none-matched"; judged: number; keywords: string[]; searched: Place[] }` | `{ state: "error"; searched: Place[]; failed: Place[] }`. The `jurisdiction` field is removed. `searched` lists the places whose search answered, `failed` the ones that did not, both in `PLACES` order.
  - `RelatedDeps.searchRelated` returns candidates with `matched: string[]`; `RelatedDeps` is otherwise unchanged.

- [ ] **Step 1: Write the failing tests** (update the fakes to the new shapes; rewrite the tests that pinned the removed behaviour: "judges only bills that share a topic word…", "reports Wisconsin as jurisdiction wi", "judges at most four bills, all in one call")
  - `searches every chosen place with the same phrases, topics first then bill terms, at most five`: topics `["rent increases", "tenant notice"]`, billTerms `["landlord and tenant", "rental agreements"]`, places `["wi","us"]` → `searchRelated` called twice, `jurisdiction` `wi` and `us`, both with `keywords: ["rent increases", "tenant notice", "landlord and tenant", "rental agreements"]`; member IDs only on the `us` call. A phrase that repeats another, ignoring case, is sent once.
  - `one place chosen searches only that place`.
  - `a bill whose title shares no word with the story is still judged`: candidate `{ title: "Large energy customer fees", matched: ["data centers"] }` for a data-centers story → passed to `judgeRelatedMany`; judged "same policy" → shown with reason `Sidebar's search of the official records for “data centers” returned this bill.`
  - `keeps the existing fact-based reasons`: a named sponsor's bill keeps the sponsor sentence; a bill sharing title words keeps `Title and story both mention: …` and does not add the search-phrase sentence.
  - `judges at most four bills per place when two places are chosen, in one list per place`: 7 candidates from each → `judgeRelatedMany` called twice with 4 titles each; `judged: 8`.
  - `judges up to eight bills in two lists of four when one place is chosen`.
  - `ranks before judging: bills found by more phrases, then shared title words, then a named sponsor`: with five candidates, the one with `matched.length === 2` is judged and the lowest-ranked one is not.
  - `one place fails, the other answers`: `wi` rejects, `us` resolves with a bill judged "same policy" → `{ state: "related", searched: ["us"], failed: ["wi"], … }`; with nothing judged related → `{ state: "error", searched: ["us"], failed: ["wi"] }`.
  - `every place fails` → `{ state: "error", searched: [], failed: ["wi","us"] }`.
  - `a story about another state is searched where the reader chose` (jurisdiction "other state", topics present) → both searches run.
  - `no phrases at all sends nothing` → `{ state: "none", reason: "not-searched", searched: [] }` and no `searchRelated` call (Review Focus 3 and 4: a bill term containing a named lawmaker's last name is dropped; only-names sends nothing; bill terms alone are searched).
  - `reports each stage`: `onStage` receives `topics`, then `searching` with the places, then `judging` with the count; no `judging` stage when nothing is judged.
  - `cloudAllowance.test.ts`: the related case runs the REAL `cloudReader(approval)` through the REAL `findRelated` with one place and 8 candidates (two lists): no `CloudNotApprovedError`; method calls exactly `findIssues` ×1, `judgeRelatedMany` ×2.
- [ ] **Step 2: Run** `npx vitest run apps/extension/test/related.test.ts apps/extension/test/cloudAllowance.test.ts` — Expected: FAIL (signature, shapes, filter).
- [ ] **Step 3: Implement.** Constants `LIST_SIZE = 4`, `MAX_JUDGED = 8`, `MAX_SHOWN = 3`. Phrases = topics then bill terms, name filter applied to both, case-insensitive de-duplication, first five. Searches run with `Promise.allSettled`. Per place: score = `2 × matched.length + shared title words + (sponsorId ? 1 : 0)`, stable sort, keep the top `MAX_JUDGED / places.length`. Lists of `LIST_SIZE` are judged one after another with `judgeRelatedMany`. Pick sorting and `MAX_SHOWN` are unchanged.
- [ ] **Step 4: Run** `npx vitest run apps/extension/test/related.test.ts apps/extension/test/cloudAllowance.test.ts` — Expected: PASS (other extension tests and typecheck still fail on `findRelated`'s callers until Task 4).
- [ ] **Step 5: Commit** `feat(panel): related bills are searched in each chosen place and judged on meaning, four at a time`

### Task 4: Panel UI — the two checkboxes, the stages, the copy

**Files:**
- Modify: `apps/extension/src/panel/NoNumberPrompt.tsx`, `apps/extension/src/panel/Results.tsx`, `apps/extension/src/panel/RelatedBills.tsx`, `apps/extension/src/panel/App.tsx`
- Test: `apps/extension/test/NoNumberPrompt.test.tsx`, `apps/extension/test/App.test.tsx`, `apps/extension/test/App.states.test.tsx` (where it covers these states)

**Interfaces:**
- Consumes: `Place`, `PLACES`, `PLACE_NAME`, `Stage`, `findRelated(page, deps, places, onStage)`, the new `RelatedResult` (Task 3).
- Produces: `NoNumberPrompt` prop `onSearch: (places: Place[]) => void`; `Results` prop `onLookForRelated: (places?: Place[]) => void` (Retry passes none and App reuses the last places); the `done` view holds `places: Place[]` and `related: RelatedResult | { state: "searching"; stage: Stage } | null` in place of the string `"searching"`.

- [ ] **Step 1: Look up the checkbox component.** Context7 for `@heroui/react` 3.2.8: `Checkbox` and `CheckboxGroup` (controlled value, label, group label, disabled). Note the library ID and what was confirmed in the commit message.
- [ ] **Step 2: Write the failing tests**
  - NoNumberPrompt: `shows "Search in" with Wisconsin Legislature and Congress, both ticked`; `unticking Congress searches Wisconsin only` (`onSearch` called with `["wi"]`); `with neither ticked the button is disabled and the prompt says "Choose at least one place to search."`; both checkboxes and the button are at least 44 px tall by class (`min-h-11`); the existing device / cloud / looked-up sentences still render.
  - App: `both places are searched by default` (`fb.searchRelated` called for `wi` and `us`); `only the ticked place is searched`; `Retry after a failed search uses the same places`; `on the cloud path the places chosen before the consent card are searched after Send`; `reading the article again shows both boxes ticked`.
  - App: the three loading lines appear in order as the stages advance (hold each fake open with a pending promise; do not wait for a line that a resolved fake may skip).
  - Results copy, exact strings from Global Constraints: none found for both places and for each single place; the related intro for `Wisconsin and Congress`, `Wisconsin`, `Congress`, on device and with the cloud model; the "could not reach" line with bills shown; the partial error body followed by the existing closing sentence, with Retry as the one filled button; the all-places error card unchanged.
  - Footer: after a two-place search the sentence lists each search phrase once (two search rows, the same words).
- [ ] **Step 3: Run** `npx vitest run apps/extension/test` — Expected: the new tests FAIL.
- [ ] **Step 4: Implement.** The checkboxes live in `NoNumberPrompt` as its own state (both ticked on mount). `App.lookForRelated(places, approval?)` stores `places` on the view, passes `onStage` to `findRelated` and maps each stage to its loading line; `openConsent("related", …)` carries the places to `sendRelated`. `resultsHavePrimary` keeps its meaning (Retry is the filled button for an error; related bills and "none" show none).
- [ ] **Step 5: Run** `npx vitest run apps/extension/test/App.test.tsx` three times, then `npm test`, `npm run typecheck`, `(cd apps/extension && npm run build)`, `(cd apps/web && npm run build)` — Expected: all PASS; both builds succeed.
- [ ] **Step 6: Commit** `feat(panel): choose where related bills are searched; the loading line says what is happening`

### Task 5: Deploy the function, measure on real stories, record the result

**Files:**
- Modify: `README.md` ("Where Firebase AI Logic runs" rows for `findIssues` and `judgeRelatedMany`: bill terms, lists of four, two places; the hybrid table's related-bills row), `docs/LEARNING-LOG.md` (entry; leave "In my words" blank), `docs/decisions/022-related-bills-search-two-places-by-meaning.md` only if a measured fact contradicts it (leave "What actually happened" blank)
- Create (git-ignored workspace): `related-set.md` (the stories and, for each, the bills a person finds by hand on the official sites), `batch-related.js`, `out-related-device.json`, `out-related-cloud.json`

**Interfaces:**
- Consumes: everything above, deployed and built.

- [ ] **Step 1: Ask Tarik before deploying** `searchRelated` (production; backward compatible: same input, one added field). Then `firebase deploy --only functions:searchRelated`, and confirm with one real request from the test panel that a Wisconsin search for `community solar` returns AB 493 or SB 559 with `matched: ["community solar"]`. Read the function's log for that request: note any rate-limit response from Open States (status 429 or `X-RateLimit` headers) and record the limit found.
- [ ] **Step 2: Assemble the set**: E1 and E2 from the existing list, Tarik's three Wisconsin Watch stories, and five more real stories with no bill number (two Wisconsin, three federal). For each, before running Sidebar, search the official sites by hand and write down the bills a person would call related. These notes are a reference, not an answer key.
- [ ] **Step 3: Run on the device** (test panel, normal mode, both boxes ticked): per story record the phrases sent, the bills judged, the picks, the reasons, and seconds from click to answer. Expected: every pick is checked against its official record and none is unrelated; each of Tarik's three stories shows at least one bill a person would agree is about its subject, where the hand search found one.
- [ ] **Step 4: Run in the cloud** (model forced unavailable in the test panel only; warn Tarik first; restore after): same record, plus cloud calls per search (expected at most 7) and one approval group per search.
- [ ] **Step 5: If any pick is unrelated, stop and report** the story, the pick, the list it was judged in and the votes. Do not tune the prompt to force a pass.
- [ ] **Step 6: Report recall and time to Tarik**: which hand-found bills were missed and why (never returned by the search, ranked below the cut, or judged different), and the seconds on device and in the cloud. This is the evidence for or against the meaning-based index (level 2).
- [ ] **Step 7: Write** the README rows and the learning-log entry; commit `docs: related bills in two places — README, learning log`.
