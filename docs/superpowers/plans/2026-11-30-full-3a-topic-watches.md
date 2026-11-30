# Full Product 3A: Topic Watches — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** The Topic watches page (website `/watches`, extension `watches.html`) matches `mockups/Watches.dc.html` in layout, copy and states: a reader creates a watch from a few words, sees the bills that match now, and sees new matches after each nightly check; the panel's "Watch this topic" (`mockups/PanelRelated.dc.html`) creates the same watch from a related-bills search.

**Architecture:** A watch is a few search phrases the reader chose plus a place, stored under the account (`users/{uid}/watches/{watchId}`) only by a callable function, `createWatch`, which validates them, enforces caps and lists the current matches at once by calling the existing `searchRelatedHandler` (nightly index first, live search as fallback). A scheduled function, `checkWatches`, runs an hour after `buildBillIndex`, searches the nightly index in memory with the existing `searchIndex`, and adds only bills the watch has never listed. The page computes "New" or "Moved" at display time from the official record (`lookupBill`), so no status is stored. No model call is added.

**Tech Stack:** `firebase-functions` 7.4.0 (`onCall`, `onSchedule`), `firebase-admin` 14.5.1, Firebase JS SDK 13.4.0, React 19, `@heroui/react` 3.2.8, Tailwind 4, Vitest, `@firebase/rules-unit-testing` 6.0.0, Playwright (harness from plan 0C).

**Spec:** `mockups/Watches.dc.html`, `mockups/PanelRelated.dc.html` (every line read, including `renderVals()`), `mockups/README.md`; `CLAUDE.md` rules 2–7; `docs/PRD.md` §Web app 3 (297–306), lines 240–252, 368, 546, 727–730; GAP-LIST phase 3; audit-C §Watches; decisions 009, 021, 022, 024, 025; plans 0C and bill-index (house style, `searchIndex`, `loadIndex`).

**Docs checked (2026-11-30):** Context7 `/firebase/firebase-functions` (7.4.0 not indexed; current docs served): `ScheduleOptions` = `schedule`, `timeZone`, `retryCount`…; scheduled functions time out at 1,800 s at most; `onDocumentCreated` exists but is not used (a callable can validate and count, a trigger runs after an unchecked write). Firebase docs tool: `firebase.google.com/docs/firestore/security/rules-fields` (`diff().affectedKeys().hasOnly([...])` to allow one field to change); `firebase.google.com/docs/firestore/query-data/index-overview` ("automatic indexes with collection group scope are not maintained by default", so the nightly collection-group read uses no filter). HeroUI 3.2.8 runtime exports confirmed in `node_modules`: `TextField`, `Label`, `Input`, `Description`, `FieldError`, `Select`, `ListBox`, `Button`, `Card`, `Chip`, `AlertDialog`, `Skeleton`, `Alert`, `Link`, `Form`, `Spinner` (compound usage as in `packages/ui/src/docket/DocketControls.tsx` and `DocketPage.tsx`).

---


> **Owner approval (2026-11-30, 11:03 CST, Tarik, AskUserQuestion):** every routine decision in this plan takes its RECOMMENDED option. Cross-plan rulings: topic watches are stored in the reader's account as the opt-in, checked nightly on the server (3a W1); the "Moved" and "Hearing" tags are GREY with the word, because amber is reserved for cloud sends (overrides the designs; 3a W6 and 5 D5). Build now (before the ~3:15 PM CST freeze): 0D bill page, 2a settings + onboarding, 0E highlights; the rest after submission.

## Decisions needed from the owner

Recommendation first. Tasks are written for the recommendations.

**W1. What a watch is and where it lives.** It is the reader's own words, sent on purpose, so CLAUDE.md's "never go to Firestore unless the user opts in" applies: creating a watch is the opt-in, one watch at a time.
- **(a) Recommended: in the account, matched nightly by the server.** Fields below. The form and the panel confirm say plainly that the words are saved and checked every night. Cost: the reader's topic words sit on Google's servers tied to the account until deleted; a new data class in the README privacy section.
- **(b) On the device only, checked when the page opens** (extension could use `chrome.alarms`). Cost: "Checked every night" is false; website and extension each see different watches (plan 0C D1 problem again); the panel's "Watch this topic" never reaches the website.
- **(c) In the account, but checked only when the reader opens the page.** Cost: words stored anyway, and nothing is "new since last night".

**W2. What "Moved" means.** (a) **Recommended:** the official record (`lookupBill`) has an action dated after the day Sidebar found the bill; otherwise "New". Works for Wisconsin (whose index has no dates), stores nothing. Cost: the docket's "Moved" means a stage change; here it means any official action. (b) Stage change since found (needs a stored stage per match). (c) Nightly diff of the index's `updated` date. Cost: Wisconsin bills never move.

**W3. Wisconsin while its index is out of date (decision 025: unused after 2026-12-03).** (a) **Recommended:** the nightly check skips Wisconsin and the watch says so; creating a watch still lists current Wisconsin matches through `searchRelatedHandler`'s live fallback. (b) Nightly live Open States search per Wisconsin watch. Cost: upstream quota grows with readers. (c) Hide Wisconsin in the Where list. Cost: design mismatch.

**W4. Caps.** (a) **Recommended:** 10 watches per account, 1–5 phrases of at most 40 characters (the related search's own limit), at most 10 matches listed per watch (dismissed ones excluded), `createWatch` 20 calls per account per day. (b) One watch per account (PRD "Should (one watch)"). (c) No caps.

**W5. Lawmakers' names in typed words.** (a) **Recommended:** refuse a phrase holding an honorific ("Sen.", "Rep.", "Senator", "Representative", "Congressman", "Congresswoman") or a roster member's first name or nickname followed by their surname (`MEMBERS_US`, decision 009). A surname alone stays allowed ("drug price", "Brown County"). Cost: Wisconsin legislators are not in any roster, so "Tony Evers" passes. (b) No filter: the reader's choice. Cost: a watch on a person reads as tracking a legislator (rule 7) and "Foster" matches foster care.

**W6. The "Moved" tag colour.** The design uses the Cloud amber (`#7A3A05` on `#FDF0E1`), which README reserves for "sent to the cloud". (a) **Recommended:** keep the design; the word carries the meaning. (b) Lookup grey.

**W7. Signing in to an existing Google account (decision 021) moves the reader to another account.** (a) **Recommended:** after the docket copy, recreate each watch under the new account with `createWatch` (same words, place, origin); matches are listed again; dismissals are not carried. (b) Say in the message that watches were not moved. Cost: silent loss otherwise.

## Design inventory

**Watches.dc.html (1360 × 820).** Shell as plan 0C (nav current "Topic watches"; no status note). Main: gap 20px.
- H1 "Topic watches" Space Grotesk 30px 600. Subtitle 14px `#475467`, margin-top 4px: "Follow an issue without knowing a bill number. Checked every night." ("Sample data." dropped.)
- `<section aria-label="New watch">`: white, 1px `#E4E7EC`, radius 12px, padding 16px 20px, flex-wrap, gap 8px, `align-items: flex-end`. Keywords field `flex: 2 1 260px`, gap 6px, label "Keywords" 13px 500, input 44px, 1px `#D0D5DD`, radius 8px, padding 0 12px, 14px, placeholder "e.g. school funding, voucher". Where field `flex: 1 1 180px`, label "Where", select 44px, options "Congress and Wisconsin" (default), "Congress", "Wisconsin". Button **Create watch** 44px, padding 0 16px, radius 8px, `#1F4FD8`, white, 14px 600 (the page's one primary).
- Watch card `<section>`: white, 1px `#E4E7EC`, radius 12px, padding 20px 24px, column, gap 12px. Header: flex-wrap, gap 8px, space-between, centred; H2 17px 600 (sample "Rent increases and tenant notice", "Insulin prices"); meta 13px `#475467`, margin-top 2px (sample "Congress and Wisconsin · last checked today, 2:00 AM · from an article you read Nov 24", "Congress · last checked today, 2:00 AM"). Buttons **Pause**, **Delete**: 44px, padding 0 14px, radius 8px, 1px `#D0D5DD`, white, 13px 600 `#101828`.
- Match row: flex-wrap, gap 12px, centred, `border-top: 1px solid #F0F2F5`, padding-top 12px. Tag 12px 600, padding 4px 9px, radius 10px: **New** `#163BA6` on `#E3ECFF`; **Moved** `#7A3A05` on `#FDF0E1`. Middle `flex: 1 1 280px`, min-width 0: link 14px 600 `#101828`, no underline, "{number} · {title}" (sample "SB 212 · Local rent regulation authority", "AB 50 · Notice period for rent increases", "H.R. 1234 · Insulin Price Cap Act", "S. 456 · Prescription Price Transparency Act"), to the bill page; note 13px `#475467`, margin-top 2px (sample "Wisconsin Senate · Introduced Jan 30", "Wisconsin Assembly · Public hearing scheduled", "U.S. House · Reported by committee Nov 19", "U.S. Senate · Introduced Oct 2"). **Add to docket** 44px, padding 0 14px, radius 8px, 1px `#1F4FD8`, white, 13px 600 `#1F4FD8`; **Dismiss** same box, 1px `#D0D5DD`, 13px 500 `#344054`.
- Only the success state is designed.

**PanelRelated.dc.html (400 × 1020), the entry point only.** After the related cards: **Watch this topic**, 44px, full width, radius 8px, 1px `#1F4FD8`, white, `#1F4FD8`, 14px 600. The "Topic found" chips, card reasons and the consent card belong to other plans (0A, 3b); this plan adds only the button and its confirm.

**Contradictions found.** (1) "from an article you read Nov 24" vs PRD:316 (no article details in Firestore): store `from: "article"` and the date only; no title, site or URL. (2) Moved amber = Cloud role (W6). (3) "last checked today, 2:00 AM": the real check runs at 05:30 Central, an hour after `buildBillIndex` (04:30); the real time is shown. (4) "Checked every night" is not true for Wisconsin after 2026-12-03 (W3). (5) PRD data model (`jurisdiction`, stored `status`) vs this plan (`where`, status computed, W2). (6) Two meanings of "Moved" (W2). (7) PRD Settings "Alerts: When a watched bill moves" has no delivery channel (GAP-LIST asks Tarik); see "Alerts" below.

## Global Constraints

- CLAUDE.md rules 1–7 and UX rules. No model call added or changed. Rule 4: every number, title, chamber, stage and date shown comes from the index or `lookupBill`; the page never shows a model's words.
- Copy verbatim from the design unless marked **NEW WORDING FOR THE OWNER TO REVIEW** (NEW). Plain, sentence case, no exclamation marks. Colours and measurements exactly as the inventory; contrast pairs already in `packages/ui/test/contrast.test.ts` cover both tags.
- HeroUI components as they come, styled by `className`; no clickable `div`s; every control at least 44 px.
- Functions never log keywords, watch names or uids: counts and index ids only.
- Shared phrase rule: `SEARCH_PHRASE = /^[\p{L}\p{N}][\p{L}\p{N} '’-]{0,39}$/u` moves from `functions/src/searchRelated.ts` (`KEYWORD`) to `packages/core`; both sides import it.
- **Ask before deploying** `firestore.rules`, `createWatch`, `checkWatches`, `searchRelated` (re-export only) and Hosting. Nothing in this plan deploys.

### Data model (W1a)

- `users/{uid}/watches/{watchId}` (auto ID): `keywords: string[]` (1–5, each `SEARCH_PHRASE`, original spelling), `where: "both" | "us" | "wi"`, `from: "typed" | "article"`, `paused: boolean`, `createdAt: Timestamp`, `lastRunAt: Timestamp`, `skipped: ("us" | "wi")[]` (places not checked on the last run). Written by functions only; the owner may change `paused` and delete.
- `users/{uid}/watches/{watchId}/matches/{billId}`: `billId`, `title` (index title or line), `foundAt: Timestamp`, `dismissed: boolean`. Written by functions only; the owner may set `dismissed` to `true` and delete.

### Matching

- Words: `parseWatchKeywords` splits on commas, trims, drops case-duplicates; 1–5 phrases; each `SEARCH_PHRASE`; refuses lawmakers' names (W5). The server repeats every check and also refuses a phrase with no content word under `search.ts` `words()` ("the bill", "act").
- A bill matches only if `matched.length > 0` (every content word of at least one phrase is in its title, headings or descriptions): BM25 alone returns any bill sharing one word.
- At creation: per place, `searchRelatedHandler({ jurisdiction, keywords, withSource: true }, uid, relatedDeps)` → matching bills, best first, top 5 per place.
- Nightly: per unpaused watch and place, `loadIndex(store, id, now)`; null → place added to `skipped`; else `searchIndex(index, keywords, { policyAreas: [], memberIds: [] })`, matching bills, top 10. **New since last checked** = matching bills with no match document (dismissed ones included, so a dismissal is final), added while fewer than 10 undismissed remain. No upstream request.
- Display: `matchTag(foundAt, record)` = "moved" when `record.latestAction.date` > the local date of `foundAt`, else "new"; no record → "new".

### Privacy and the ledger (rule 5)

| When | What leaves the device | To | Ledger row (task / where / sent) |
| --- | --- | --- | --- |
| Create (form) | the phrases as typed, the place, `from: "typed"` | `createWatch`; stored in the account; the index, or Congress.gov/GovInfo/Open States as the live search already does | "Create topic watch" / account / `Keywords you chose: "school funding", "voucher". Where: Congress and Wisconsin. Saved to your Sidebar account and checked against official records every night.` (NEW) |
| Create (panel) | the search phrases already sent for this story (on-device, name-filtered), the places searched, `from: "article"`; never the headline, URL or text | same | same row, "Keywords chosen on this device from the story: …" (NEW) |
| Open the page | request for the account's watches | Firestore | "Load your topic watches" / account / "Request for your topic watches and their matches" |
| Each shown match | bill ID | `lookupBill` | existing "Fetch official record" row |
| Pause, Resume, Dismiss, Delete | watch ID (and bill ID) | Firestore | "Pause topic watch" / "Resume topic watch" / "Dismiss a watch match" (`Bill ID: …`) / "Delete topic watch" (`Watch ID … and its N listed bills`) |
| Add to docket | bill ID | Firestore | existing "Save to docket" |
| Nightly check | nothing from the device | — | none; the watch's "last checked" line is the record (README says so) |

None of these rows has `door: "private"`; "Article text sent" is unchanged. "On-device only" mode does not hide watches (no model call).

### Cost and limits

Per account: W4 caps; `createWatch` makes at most two `searchRelatedHandler` calls, which use the index (no upstream request) or count against the existing `searchesPerAccount` limit. Nightly: one run, `{ schedule: "30 5 * * *", timeZone: "America/Chicago", memory: "1GiB", timeoutSeconds: 1800, maxInstances: 1, retryCount: 0 }`; reads every watch (collection group, no filter; paused skipped in code) and its match IDs; `searchIndex` takes 3–7 ms per place on the loaded index, so 10,000 watches fit in about 2 minutes; writes only new matches plus one update per watch. Page: one Firestore load plus one `lookupBill` per shown match (cached 6 hours server-side; at most 100 for 10 full watches).

### Alerts

In-app only: the New and Moved tags on the Watches page. No email, push, browser notification, nav badge or panel note; the Settings "Alerts" choice (plan 2a) stays unwired until the owner picks a delivery channel in a new decision.

## Review Focus

1. **Words that are not a topic:** "", " , ", "the bill", "act", `"insulin" prices`, `price: cap`, a 41-character phrase, six phrases, "Sen. Baldwin", "Tammy Baldwin", "Bernie Sanders". Each gets its field message and never reaches `createWatch`; the server refuses the same with `invalid-argument`. Tests in Tasks 1 and 3.
2. **Wisconsin index out of date:** a "both" watch is checked for Congress only; `skipped: ["wi"]`; the meta adds "Wisconsin not checked: Sidebar's Wisconsin index is out of date." (NEW); creation still lists Wisconsin matches from the live search. Tests in Tasks 3 and 4.
3. **A watch deleted during the nightly run:** the job updates the watch first with an existence precondition and writes matches only if that succeeds, so no orphan matches. Test in Task 3.
4. **Sign-in moves to an existing Google account (W7):** each old watch is recreated under the new account; a failure leaves the docket message intact and adds "Your topic watches could not be moved. Create them again on this account." (NEW). Test in Task 5.
5. **Many matches, failed or limited lookups, bills already saved:** a row whose lookup fails still shows its number and index title, tag New, note "Could not reach the official record"; a bill already in the docket shows a disabled "In your docket" (NEW) instead of a second save (the rules refuse it). Test in Task 4.

---

## File map and parallel work

| Task | Files | Runs alongside |
| --- | --- | --- |
| 1. Watch words (core) | `packages/core/src/watchWords.ts`, `packages/core/src/index.ts`, `packages/core/test/watchWords.test.ts`, `functions/src/searchRelated.ts` (import `SEARCH_PHRASE`) | Task 2 |
| 2. Rules | `firestore.rules`, `rules-test/rules.test.ts` | Task 1, 3, 4 |
| 3. Functions | `functions/src/watches/{create,check,types}.ts`, `functions/src/index.ts`, `functions/test/watches.{create,check}.test.ts` | Task 2, 4 (after 1) |
| 4. Page (shared UI) | `packages/ui/src/watches/*`, `packages/ui/src/shell/PlannedPage.tsx`, `packages/ui/src/index.ts`, `packages/ui/test/{watchFormat,watchData,WatchesPage}.test.ts(x)` | Task 2, 3 (after 1) |
| 5. Wiring, both packagings | `apps/web/src/{App,services,firebase,auth}.ts(x)`, `apps/web/e2e/{fakeServices.ts,watches.spec.ts}`, `apps/web/test/{App,auth}.test.ts(x)`, `apps/extension/src/pages/watches.tsx`, `apps/extension/src/firebase.ts`, `docs/qa/2026-11-30/3a-*` | after 3 and 4 |
| 6. Panel entry point | `apps/extension/src/panel/{WatchTopic.tsx,Results.tsx}`, `apps/extension/test/WatchTopic.test.tsx` | after 5 |
| 7. Records and docs | `README.md`, `docs/decisions/NNN-*.md`, `docs/LEARNING-LOG.md`, `.superpowers/sdd/2026-11-29-full-product/GAP-LIST.md` | after 6 |

**Shared files other plans may also touch** (controller orders merges): `functions/src/index.ts` (plan 4 legislator functions), `firestore.rules` and `rules-test/rules.test.ts` (plans 2a, 4, 5), `packages/core/src/index.ts`, `packages/ui/src/index.ts`, `packages/ui/src/shell/PlannedPage.tsx` (2a removes "settings"), `apps/web/src/App.tsx`, `apps/web/src/services.ts`, `apps/web/e2e/fakeServices.ts` (2a, 4, 5), `apps/web/src/auth.ts` (decision 021 flow), `apps/extension/src/firebase.ts`, `apps/extension/src/panel/Results.tsx` (3b), `README.md`, `docs/LEARNING-LOG.md`, GAP-LIST, decision numbers (assign the next free numbers at merge). Nav and routes are unchanged (0C already has `/watches` and `watches.html`).

## Not in this plan

"Topic found" chips and panel card changes (0A/3b); topic suggestions from the interest profile (PRD:208, phase 2); alert delivery; Clients' per-client watches (plan 5); docket topic grouping (done in 0C D3a); a lasting Wisconsin index fix (decision 025).

---

### Task 1: Watch words

**Files:** Create `packages/core/src/watchWords.ts`, `packages/core/test/watchWords.test.ts`; Modify `packages/core/src/index.ts`, `functions/src/searchRelated.ts` (replace `KEYWORD` with the import).

**Interfaces — Produces:** `SEARCH_PHRASE: RegExp`; `type WatchWhere = "both" | "us" | "wi"`; `placesOf(w: WatchWhere): ("us" | "wi")[]`; `WHERE_LABEL: Record<WatchWhere, string>` ("Congress and Wisconsin", "Congress", "Wisconsin"); `lawmakerNameIn(phrase: string, members: readonly Member[]): boolean`; `parseWatchKeywords(text: string, members: readonly Member[]): { ok: true; keywords: string[] } | { ok: false; message: string }`; `watchName(keywords: readonly string[]): string`.

- [ ] **Step 1: Write the failing tests.** `parseWatchKeywords("school funding, voucher")` → `["school funding", "voucher"]`; `"Insulin, insulin"` → `["Insulin"]`; messages (all NEW): `""` → "Enter a few words about an issue, such as school funding."; six phrases → "Use at most five phrases, separated by commas."; 41 characters → `"${p.slice(0, 20)}…" is too long. Keep each phrase under 40 characters.`; `price: cap` → `"price: cap" can use only letters, numbers, spaces, hyphens and apostrophes.`; "Sen. Baldwin", "Tammy Baldwin", "Bernie Sanders" → `"${p}" looks like a lawmaker's name. Topic watches follow issues, not people.`; "drug price", "Brown County" pass. `watchName(["rent increases", "tenant notice"])` = "Rent increases and tenant notice"; three → "A, b and c"; one → capitalised. `placesOf("both")` = `["us", "wi"]`. Existing `functions/test/searchRelated.test.ts` passes unchanged.
- [ ] **Step 2: Run** `npx vitest run packages/core/test/watchWords.test.ts` — Expected: FAIL (module missing).
- [ ] **Step 3: Implement.** Names: tokens via the `names.ts` tokenizer rule (NFD, accents stripped, lower case); true when any token is an honorific or two consecutive tokens equal a member's (`first` or `nickname`) and `last`.
- [ ] **Step 4: Run** `npx vitest run packages/core functions/test/searchRelated.test.ts && pnpm typecheck` — Expected: PASS.
- [ ] **Step 5: Commit** `feat(core): rules for a topic watch's words, shared with the related search`

### Task 2: Firestore rules

**Files:** Modify `firestore.rules` (inside `match /users/{uid}`), `rules-test/rules.test.ts`.

- [ ] **Step 1: Write the failing tests** (`describe("users/{uid}/watches")`, seeding with `env.withSecurityRulesDisabled`): owner reads a watch and its matches; another user and an unauthenticated user cannot read either; owner `create` of a watch or a match fails; owner sets `paused: true` then `false`; changing `keywords`, `where`, `lastRunAt` or adding a field fails; `paused: "yes"` fails; owner deletes a match and the watch; dismissing (`dismissed: true`) succeeds, `dismissed: false` after true fails, changing `title` fails; the `everything else` block still denies `billIndex`.
- [ ] **Step 2: Run** `pnpm test:rules` (emulator; the repo's existing script) — Expected: new tests FAIL.
- [ ] **Step 3: Implement.** `match /watches/{watchId} { allow read, delete: if isOwner(uid); allow create: if false; allow update: if isOwner(uid) && request.resource.data.diff(resource.data).affectedKeys().hasOnly(['paused']) && request.resource.data.paused is bool; match /matches/{billId} { allow read, delete: if isOwner(uid); allow create: if false; allow update: if isOwner(uid) && request.resource.data.diff(resource.data).affectedKeys().hasOnly(['dismissed']) && request.resource.data.dismissed == true; } }` Header comment: what a watch holds and that functions write it.
- [ ] **Step 4: Run** `pnpm test:rules` — Expected: PASS, including every old test.
- [ ] **Step 5: Commit** `feat(rules): topic watches and their matches, owner-only, written by functions`

### Task 3: `createWatch` and `checkWatches`

**Files:** Create `functions/src/watches/types.ts`, `create.ts`, `check.ts`, `functions/test/watches.create.test.ts`, `watches.check.test.ts`; Modify `functions/src/index.ts` (extract the `searchRelated` deps object into `const relatedDeps` used by both callables; export `createWatch`, `checkWatches`).

**Interfaces — Consumes:** Task 1; `searchRelatedHandler`, `RelatedDeps`, `searchIndex`, `loadIndex`, `words`, `createRateLimiter`, `congressForDate`, `wiSessionForDate`.
**Produces:** `interface WatchStore { count(uid): Promise<number>; findSame(uid, keywords, where): Promise<string | null>; create(uid, watch: NewWatch, matches: NewMatch[]): Promise<string>; listAll(): AsyncIterable<{ path: string; watch: StoredWatch; matchIds: Set<string>; undismissed: number }>; finishRun(path, run: { at: Date; skipped: ("us"|"wi")[] }, add: NewMatch[]): Promise<boolean> }` (Firestore version in `types.ts`; `finishRun` updates the watch with `{ exists: true }` precondition, then writes matches, returns false when the watch is gone); `createWatchHandler(data: unknown, uid: string | undefined, d: { related: RelatedDeps; store: WatchStore; allow(uid): boolean; now(): Date }): Promise<{ watchId: string; matches: number; existing: boolean }>`; `runWatchChecks(d: { store: WatchStore; index(id: string): Promise<readonly IndexedBill[] | null>; now(): Date }): Promise<{ checked: number; added: number; skipped: number; failed: number }>`; `createWatch = onCall({ maxInstances: 5, memory: "512MiB" }, …)` with a 20/day per-account limiter; `checkWatches = onSchedule(<Cost and limits options>, …)`.

- [ ] **Step 1: Write the failing tests.** Create: unauthenticated → `unauthenticated`; every Review Focus 1 input → `invalid-argument` and no store write; an 11th watch → `resource-exhausted` "You have 10 topic watches. Delete one to add another." (NEW); same words and place → `{ existing: true }` with the old ID, no write; "both" calls `searchRelatedHandler` once per place with `withSource: true`, keeps only `matched.length > 0`, top 5 per place, writes `paused: false`, `lastRunAt = createdAt = now`, `skipped: []`; a place whose search rejects is created with that place in `skipped`; a logger spy never receives a keyword or uid. Check: paused watch untouched; a bill already listed (dismissed or not) not re-added; at most 10 undismissed; stale `wi` index (`index` → null) → `skipped: ["wi"]`, Congress still checked; `finishRun` false → no matches written, counted in `checked` only; one watch throwing → `failed: 1`, the rest checked; `index` called once per index id per run.
- [ ] **Step 2: Run** `npx vitest run functions/test/watches.create.test.ts functions/test/watches.check.test.ts` — Expected: FAIL.
- [ ] **Step 3: Implement** to the Interfaces; `listAll` reads `collectionGroup("watches")` (no filter) and each watch's `matches` IDs.
- [ ] **Step 4: Run** `npx vitest run functions/test && npx tsc -p functions --noEmit && pnpm -F functions build` — Expected: PASS.
- [ ] **Step 5: Commit** `feat(functions): create a topic watch with its current matches; check every watch nightly against the bill index`

### Task 4: The Topic watches page

**Files:** Create `packages/ui/src/watches/{format.ts,data.ts,WatchesPage.tsx,NewWatchForm.tsx,WatchCard.tsx}`, `packages/ui/test/{watchFormat.test.ts,watchData.test.ts,WatchesPage.test.tsx}`; Modify `packages/ui/src/index.ts`, `packages/ui/src/shell/PlannedPage.tsx` (drop the "watches" entry).

**Interfaces — Consumes:** Task 1; `chamberLabel`, `shortDate`, `rowNumber`-style numbering via `displayNumber`, `stageFromRecord`, `stageLabel`, `UNREACHABLE_TITLE`.
**Produces:** `interface Watch { id; keywords: string[]; where: WatchWhere; from: "typed" | "article"; paused: boolean; createdAt: Date; lastRunAt: Date; skipped: ("us"|"wi")[]; matches: WatchMatch[] }`, `interface WatchMatch { billId; title; foundAt: Date }` (undismissed only); `data.ts`: `listWatches(db, uid, ledger): Promise<Watch[]>`, `setPaused(db, uid, id, paused, ledger)`, `dismissMatch(db, uid, id, billId, ledger)`, `deleteWatch(db, uid, watch, ledger)` (one `writeBatch`: matches, then the watch); `format.ts`: `checkedLabel(at, now)` ("today, 2:00 AM", "yesterday, 2:00 AM", "Nov 28, 2:00 AM", other years "Nov 28, 2025, 2:00 AM"), `metaLine(w, now)` (`${WHERE_LABEL} · last checked ${…}` + ` · from an article you read ${Mon D}` when `from === "article"` + ` · paused` NEW), `matchTag(foundAt, record | null)`, `matchNote(record, now)` = `${chamberLabel} · ${stageLabel} ${shortDate(latestAction.date)}`, `createWatchSent(keywords, where, from)`; `WatchesPageProps { loadWatches(); createWatch(i: { keywords: string[]; where: WatchWhere; from: "typed" }): Promise<{ watchId: string; matches: number; existing: boolean }>; setPaused; dismiss; deleteWatch; lookupBill(id): Promise<BillRecord>; savedIds(): Promise<Set<string>>; addBill(r: BillRecord): Promise<void>; billHref(id): string; members: readonly Member[]; now?: () => Date }`.

Controls: `Form` with `TextField` + `Label` "Keywords" + `Input` (placeholder as designed) + `Description` (NEW: "Saved to your Sidebar account and checked against official records every night. Nothing about what you read is saved with them.") + `FieldError`; `Select` + `Label` "Where" + `ListBox` (three options, default "Congress and Wisconsin"); `Button` "Create watch" (pending "Checking the official records…" NEW). Card `Button`s "Pause"/"Resume" (NEW), "Delete" → `AlertDialog` (NEW: heading `Delete the watch "${name}"?`; body "Its keywords and listed bills are deleted from your account. Bills in your docket stay."; "Cancel", "Delete"). Rows: `Chip` tag, `Link` "{number} · {title}", `Button` "Add to docket" (status `Saved ${number}. Only the bill number was sent.` KEPT wording), disabled "In your docket" when saved, `Button` "Dismiss" (`aria-label` `Dismiss ${number} from "${name}"`).

Four states (page; NEW): loading "Loading your topic watches…" with the form and two 120 px card skeletons, `aria-busy`; empty: form plus card "You have no topic watches yet" / "Type a few words about an issue, such as school funding, and Sidebar lists the bills that match now, then checks every night for new ones."; error "Could not load your topic watches" / "Your watches are safe. Check your connection and try again." / Retry; success as designed. Per watch: rows loading (44 px skeleton rows), empty "No bill matches these words yet. Sidebar checks again tonight.", a failed lookup (number from the ID, index title, note `UNREACHABLE_TITLE`), Review Focus 2's skipped line. Form results: created `Watching "${name}". ${n} matching bill${n === 1 ? "" : "s"} found now.`; existing `You already watch "${name}".`; errors from Task 3 shown as `FieldError`; other failure "Could not create the watch. Nothing was saved. Try again."; Pause/Dismiss/Delete failures put the row back with `Could not ${verb}. Try again.`

- [ ] **Step 1: Write the failing tests.** `watchFormat.test.ts`: every `checkedLabel` case; `metaLine` for both design samples (fixed clock 2026-11-30 12:00, `lastRunAt` 02:00) gives the design's exact strings; `matchTag` new/moved/no record; `matchNote` for the four sample bills; `createWatchSent` exact. `watchData.test.ts` (fake Firestore wrappers as `docketData.test.ts`): each function appends its ledger row before the request; `deleteWatch` deletes matches then the watch in one batch. `WatchesPage.test.tsx`: the four page states with their copy; create → status line; Review Focus 1 inputs show messages and `createWatch` not called; Pause toggles to Resume; Delete asks first, Cancel deletes nothing; Dismiss removes the row; Review Focus 2 and 5 cases; roles: `region` "New watch", `textbox` "Keywords", button "Create watch", one `heading` level 2 per watch.
- [ ] **Step 2: Run** `npx vitest run packages/ui/test/watchFormat.test.ts packages/ui/test/watchData.test.ts packages/ui/test/WatchesPage.test.tsx` — Expected: FAIL.
- [ ] **Step 3: Implement** with the inventory's measurements.
- [ ] **Step 4: Run** `pnpm test && pnpm typecheck && pnpm -r build` — Expected: PASS.
- [ ] **Step 5: Commit** `feat(watches): Topic watches page with create, pause, delete, dismiss and add to docket`

### Task 5: Wiring on the website and in the extension

**Files:** see the file map.

**Interfaces — Produces:** in each app's `firebase.ts`, `createWatch(i): Promise<{ watchId; matches; existing }>` (ledger row via `createWatchSent`, then the callable); `Services` gains `loadWatches`, `createWatch`, `setPaused`, `dismiss`, `deleteWatch`, `savedIds`; `moveIntoGoogleAccount` gains `listTempWatches` and `recreateWatch` steps (W7).

- [ ] **Step 1: Write the failing tests.** `App.test.tsx`: `/watches` renders `WatchesPage` (not `PlannedPage`) with nav current "Topic watches". `auth.test.ts`: moving accounts recreates two watches with their words and `from`; a failing recreate keeps the docket message and adds Review Focus 4's sentence. `fakeServices.ts`: the design's two watches and four matches (H.R. 1234 action 2026-11-19 after `foundAt` 2026-11-10 → Moved; S. 456 → New; AB 50 → Moved; SB 212 → New), `?fake=loading|empty|error`. `e2e/watches.spec.ts` (desktop and phone): headings and meta lines exact; create "school funding" → status line and a new card; "Tammy Baldwin" → name message; Dismiss SB 212 → row gone; Add to docket H.R. 1234 → saved status; Delete → dialog → card gone; keyboard order Keywords, Where, Create watch, then each card's Pause, Delete, rows' link, Add to docket, Dismiss.
- [ ] **Step 2: Run** `npx vitest run apps/web/test && pnpm test:e2e watches` — Expected: FAIL.
- [ ] **Step 3: Implement**; the extension page wires `db`, `ledger`, `ensureSignedIn`, `lookupBill`, `MEMBERS_US` the same way as `docket.tsx`.
- [ ] **Step 4: Run** `pnpm test && pnpm typecheck && pnpm -r build && pnpm test:e2e` — Expected: PASS; `apps/extension/dist/watches.html` renders the page.
- [ ] **Step 5: Against the design.** Screenshots `docs/qa/2026-11-30/3a-watches-{desktop,phone,loading,empty,error}.png`; compare with the Watches board of the rendered designs at 1360 × 820 region by region (header, form, card header, match rows) and measure with `getComputedStyle`: H1 30px/600 Space Grotesk; form card padding 16px 20px; inputs and buttons 44 px; Create watch background `rgb(31, 79, 216)`; card padding 20px 24px; H2 17px 600; tag New `rgb(227, 236, 255)`/`rgb(22, 59, 166)`, Moved `rgb(253, 240, 225)`/`rgb(122, 58, 5)`; row border-top `rgb(240, 242, 245)`; Add to docket border `rgb(31, 79, 216)`. Mismatch rule as plan 0C Task 2. Expected differences only: real times, NEW wording, "In your docket".
- [ ] **Step 6: Commit** `feat(web, extension): topic watches on both packagings, kept when moving to a Google account`

### Task 6: "Watch this topic" in the panel

**Files:** Create `apps/extension/src/panel/WatchTopic.tsx`, `apps/extension/test/WatchTopic.test.tsx`; Modify `apps/extension/src/panel/Results.tsx` (lines 102–109: after `RelatedBills` and under the "No pending legislation found" card).

**Interfaces — Consumes:** `createWatch` (Task 5), `RelatedResult.keywords`, `.searched`, `placeNames`, `watchName`. **Produces:** `WatchTopic(props: { keywords: string[]; places: readonly Place[]; create: typeof createWatch; watchesHref: string })`.

Copy (NEW except the button): button "Watch this topic" (design); confirm card: title "Watch this topic?", body `Sidebar will save these words to your account and check ${placeNames(places)} for new bills every night: ${keywords.join(", ")}. The article is not saved.`, buttons "Create watch" (primary) and "Cancel"; success `Watching "${watchName(keywords)}". See it in Topic watches.` with a link to `watches.html`; failure "Could not create the watch. Nothing was saved." + Retry. Shown only when `keywords.length > 0` and `searched.length > 0`; `where` = "both" for two places, else the one place; `from: "article"`.

- [ ] **Step 1: Write the failing tests:** the button appears in the related and none-found states, not in not-searched or error; Cancel sends nothing; Create calls `create` once with the exact keywords, place and `from: "article"`; success and failure copy; the button is 44 px and full width.
- [ ] **Step 2: Run** `npx vitest run apps/extension/test/WatchTopic.test.tsx` — Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** `pnpm test && pnpm typecheck && pnpm -r build` — Expected: PASS. Panel screenshot `docs/qa/2026-11-30/3a-panel-watch.png` compared with PanelRelated's button (height, border `rgb(31, 79, 216)`, 14px 600).
- [ ] **Step 5: Commit** `feat(panel): watch a story's topic from the related bills`

### Task 7: Records, README, gap list, deploy request

- [ ] **Step 1: Decision records** for W1–W7 as decided (next free numbers), owner's format: Decision; Why this came up; Options with real costs; What we chose and why (Tarik for W1–W7); What we gave up; How we'll know (e.g. W1: "a watch created in the panel appears on the website with its matches"; W3: "after 2026-12-03 a Wisconsin watch says it was not checked"); **What actually happened** left blank. Jargon defined inline ("a scheduled function (a program Google runs at a set time)").
- [ ] **Step 2: README.** Privacy design: what a watch stores, where, that it is checked nightly on the server and deleted with Delete; Firestore paths; "Where Firebase AI Logic runs" unchanged (say so in the commit message). Setup for judges: create a watch on `/watches`.
- [ ] **Step 3: Learning log** dated 2026-11-30 (expected: a watch needs its own search; happened: the nightly index and `searchRelatedHandler` already answer it, and "Moved" is simpler read from the official record than stored; now believe: build the index once, ask it many questions). "In my words:" left blank.
- [ ] **Step 4: GAP-LIST** phase 3: watches done or open, with screenshot paths and remaining differences.
- [ ] **Step 5: Run** `pnpm test && pnpm test:rules && pnpm typecheck && pnpm -r build && pnpm test:e2e` — Expected: PASS. **Commit** `docs: topic watches decisions, README and learning log`.
- [ ] **Step 6: Ask the owner** before `firebase deploy --only firestore:rules,functions:createWatch,functions:checkWatches,functions:searchRelated,hosting:web`. After a go-ahead: create one watch on the live site, confirm its matches, trigger `checkWatches` once from the console, confirm `lastRunAt` and `skipped`, and repeat Task 5 Step 5 on `https://sidebar-law.web.app` and in the reloaded extension.
