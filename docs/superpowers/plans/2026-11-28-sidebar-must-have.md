# Sidebar Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Ship Sidebar's five must-have items (bill cards in a Chrome side panel, docket with changed strip, bill page, privacy ledger, setup layer) on `sidebar-law.web.app` and as an unpacked extension, then add should-have items as separate, skippable phases.

**Architecture:** A pnpm monorepo. `packages/core` holds pure logic (bill IDs, number patterns, Congress/session dates, stage rules, fit checks, ledger). `packages/ai` is the only code that imports `firebase/ai`; a guard runs before every on-device call. `packages/ui` holds React screens packaged twice: inside the MV3 extension (primary) and on Firebase Hosting. Two callable Cloud Functions fetch official records and mint sign-in passes.

**Tech Stack:** TypeScript, pnpm 10 workspaces, Vitest, React 19, Vite, Tailwind CSS v4, HeroUI v3 (open source), Firebase JS SDK 13.4.0 (`@firebase/ai` 3.1.0), Firebase Cloud Functions (Node, 2nd gen), Firestore, Remote Config, App Check, Auth, Chrome MV3 side panel.

**Spec:** `docs/superpowers/specs/2026-11-28-sidebar-must-have-design.md` (approved 2026-11-28). Background: `CLAUDE.md`, `KICKOFF.md`, `docs/PRD.md`, `mockups/`. Decisions: `docs/decisions/001`–`006`.

## Global Constraints

- Every model call goes through `firebase/ai`, imported only in `packages/ai`. No other Gemini SDK, no raw HTTP to Gemini, including in functions.
- Article text, personal context and interest data enter only the private door (`packages/ai/src/private.ts`), which creates `ONLY_ON_DEVICE` instances only.
- `assertOnDeviceReady()` runs before every `ONLY_ON_DEVICE` call in either door and refuses unless `LanguageModel` exists and `availability()` returns `available`.
- No must-have task uses `PREFER_ON_DEVICE`, `PREFER_IN_CLOUD` or `ONLY_IN_CLOUD`.
- Facts (status, sponsors, dates) come only from `lookupBill`; the model never supplies them. A candidate that fails any fit gate is dropped, never shown.
- Bill ID format: `us-{congress}-{type}-{number}` and `wi-{session}-{type}-{number}`, lowercase.
- Firestore docket documents hold exactly `billId`, `savedAt`, `lastSeenActionDate`, `lastSeenActionText`.
- API keys live in Secret Manager for functions and in `.env.local` (gitignored) for local tests. Never in the repo, the extension, or logs.
- Every model call and every outbound action Sidebar's code starts writes one ledger row (spec 7.4 table).
- Neutral: no scoring, no party colours, party as a word, same layout for every bill, wording "related because" / "check the official text".
- UX: every panel and page has loading (skeleton + one line), empty, error (with Retry), success; one primary action per screen and card; controls at least 44 px; contrast at least 4.5:1; one source badge per AI block (On-device, Cloud, Lookup) with a word, never colour alone. Colour roles from `mockups/README.md`.
- Google Chrome desktop only. Without `LanguageModel`, show "Sidebar needs Google Chrome".
- Before code against any library, fetch current docs with Context7 (MCP, or `npx ctx7@latest` if the MCP is down) at the pinned version, and say in one line what was checked. Firebase setup uses the Firebase agent skills; Firebase CLI always as `npx -y firebase-tools@latest`. Extension code uses the `chrome-extensions` skill and keeps `apps/extension/CHROMEWEBSTORE.md` current. Web platform code consults `modern-web-guidance`. Firestore rules are written by the `firebase:firestore-rules-author` agent.
- Firebase project `gen-lang-client-0217307669`; Hosting site `sidebar-law`; extension app ID `1:356799590352:web:025c69b7efe82b073993d5`.
- Commits: `<type>: <description>`; end with the attribution line from the session.
- Feature freeze Sunday Nov 29 evening. Submit by Monday Nov 30, 2:00 PM Central.

## Review Focus

1. **The same bill cited several times, or many bills in one article.** Expect one card per bill, at most 10 candidates checked, no duplicate cards. Test in Task 3 (`dedupes repeated citations`, `caps at 10 candidates`).
2. **The reader clicks "Read this article" while the model is still downloadable or downloading.** Expect the model-status state, never a multi-minute silent wait (an `ONLY_ON_DEVICE` call waits for the download). Test in Task 6 (`refuses while downloading`).
3. **A page with no article text, or a very long page (over 200,000 characters).** Expect "Sidebar could not read this page" for under 200 characters of text; long pages are scanned by code in full and never sent whole to the model. Test in Task 3 (`scans a 300k-character page in under 200 ms`) and Task 10 (empty-page state).
4. **An upstream API is down, rate-limited, or returns a bill with no sponsor or no summary.** Expect the card's error state with Retry and "Your article was not sent anywhere", or the field shown as "Not listed in the official record", never a crash or a blank. Tests in Task 8 (`maps 429 and 5xx to unavailable`) and Task 7 (`sponsor null when absent`).
5. **Offline.** Expect on-device checks to run, lookups to fail into the error state, and the panel to say "You are offline". Test in Task 10 (`offline shows on-device results and queues nothing`).

---

## Phase 0: Prerequisites (Tarik)

These are owned by Tarik because they involve billing, a console, or installing software on his Mac. Each lists the task that first needs it.

- [ ] **P1 (before Task 8): Enable Blaze** at `https://console.firebase.google.com/project/gen-lang-client-0217307669/overview?purchaseBillingPlan=metered`, with a $10 budget alert.
- [ ] **P2 (before Task 10): Provision AI Logic.** In a terminal: `cd ~/Projects/sidebar && npx -y firebase-tools@latest init ailogic` and choose the Gemini Developer API.
- [ ] **P3 (before Task 9): Install a Java runtime** for the Firestore emulator, for example `brew install openjdk@21`, then follow brew's printed `PATH` line. Verify: `java -version`.
- [ ] **P4 (before Task 10): Enable sign-in providers** in Console > Authentication > Sign-in method: Anonymous and Google. Add `sidebar-law.web.app` under Settings > Authorized domains.
- [ ] **P5 (before Task 1 pushes): Create the public GitHub repo** `sidebar` under Tarik's account, or tell the agent to run `gh repo create sidebar --public --source . --remote origin`. Creating a public repo publishes the code; the agent asks before running it.

---

## Phase 1: Must-have

### Task 1: Repo scaffold

**Files:**
- Create: `package.json`, `pnpm-workspace.yaml`, `tsconfig.base.json`, `vitest.workspace.ts`, `LICENSE` (Apache-2.0 text), `firebase.json`, `.firebaserc`
- Create: `packages/core/{package.json,tsconfig.json,src/index.ts}`, `packages/ai/{…}`, `packages/ui/{…}`, `apps/extension/{…}`, `apps/web/{…}`, `functions/{package.json,tsconfig.json,src/index.ts}`
- Create: `packages/core/test/fixtures/` with copies of `congress-hr1.json`, `congress-hr1-actions.json`, `congress-hr1-summaries.json`, `congress-hr1-cosponsors.json`, `cg-hr2.json` (rename `congress-hr2-119.json`), `os-wi-ab50.json` (rename `openstates-wi-2025-ab50.json`) from `/private/tmp/claude-502/-Users-tarikmoody-Projects-sidebar/a31d15d8-27a0-41ef-9eb7-2feede6de4b5/scratchpad/first-hour/`
- Keep: `.gitignore`, `.env.local` (already present; `.env.local` must stay untracked)

**Interfaces:**
- Produces: workspace package names `@sidebar/core`, `@sidebar/ai`, `@sidebar/ui`; scripts `pnpm test`, `pnpm -F extension build` (output `apps/extension/dist`), `pnpm -F web dev`, `pnpm -F web build` (output `apps/web/dist`); Hosting target `web` mapped to site `sidebar-law`.

- [ ] **Step 1:** Fetch current docs with Context7 for pnpm workspaces, Vitest workspaces, Vite 7+ React setup, Tailwind CSS v4 Vite plugin, and HeroUI v3 installation. Record versions in a scratch note for Task 17.
- [ ] **Step 2:** `git init`, then create the workspace files above. `apps/extension` builds a manifest with `sidePanel`, `scripting`, `tabs`, `storage`, `host_permissions: ["<all_urls>"]`, an `action` key, a service worker that calls `chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: true })`, and a side panel page rendering the text "Sidebar". `apps/web` renders "Sidebar". Use the `chrome-extensions` skill for the manifest; create `apps/extension/CHROMEWEBSTORE.md` from its template with a justification per permission.
- [ ] **Step 3:** `npx -y firebase-tools@latest target:apply hosting web sidebar-law --project gen-lang-client-0217307669`; `firebase.json` hosting entry uses `"target": "web"` and `"public": "apps/web/dist"`.
- [ ] **Step 4:** Write `packages/core/test/smoke.test.ts` asserting `1 + 1 === 2` and that each fixture file parses as JSON. Run `pnpm test`. Expected: PASS.
- [ ] **Step 5:** Verify no secret is tracked: `git status --porcelain | grep -c env.local` prints `0`; `git check-ignore .env.local` prints `.env.local`.
- [ ] **Step 6 (browser check):** `pnpm -F extension build`, load `apps/extension/dist` unpacked in Google Chrome, click the toolbar icon: the panel shows "Sidebar". `pnpm -F web dev`: the page shows "Sidebar".
- [ ] **Step 7:** Commit `chore: scaffold monorepo, extension and web shells`.

### Task 2: Bill IDs and display numbers

**Files:** Create `packages/core/src/billId.ts`; Test `packages/core/test/billId.test.ts`

**Interfaces:**
- Produces:
  - `type Jurisdiction = 'us' | 'wi'`
  - `type BillType = 'hr' | 's' | 'hres' | 'sres' | 'hjres' | 'sjres' | 'hconres' | 'sconres' | 'ab' | 'sb' | 'ajr' | 'sjr'`
  - `interface BillIdParts { jurisdiction: Jurisdiction; congressOrSession: number; type: BillType; number: number }`
  - `formatBillId(p: BillIdParts): string`
  - `parseBillId(id: string): BillIdParts | null`
  - `BILL_ID_PATTERN: RegExp`
  - `displayNumber(p: Pick<BillIdParts,'jurisdiction'|'type'|'number'>): string`

- [ ] **Step 1:** Write tests: `formatBillId({jurisdiction:'us',congressOrSession:118,type:'hr',number:2}) === 'us-118-hr-2'`; `formatBillId({jurisdiction:'wi',congressOrSession:2025,type:'ab',number:50}) === 'wi-2025-ab-50'`; `parseBillId('wi-2025-ab-50')` round-trips; `parseBillId('us-118-hr-2; drop')`, `parseBillId('US-118-HR-2')`, `parseBillId('ca-2025-ab-5')` return `null`; `displayNumber` gives `'H.R. 2'`, `'S. 456'`, `'H.Res. 7'`, `'S.J.Res. 3'`, `'AB 50'`, `'SB 12'`.
- [ ] **Step 2:** `pnpm vitest run packages/core/test/billId.test.ts`. Expected: FAIL (module missing).
- [ ] **Step 3:** Implement in `billId.ts`.
- [ ] **Step 4:** Run again. Expected: PASS.
- [ ] **Step 5 (browser check):** `pnpm vitest --ui`; the billId suite is green in the browser.
- [ ] **Step 6:** Commit `feat(core): bill ID format and display numbers`.

### Task 3: Bill-number candidates

**Files:** Create `packages/core/src/candidates.ts`; Test `packages/core/test/candidates.test.ts`

**Interfaces:**
- Consumes: `BillType`, `Jurisdiction` (Task 2)
- Produces:
  - `interface Candidate { raw: string; jurisdiction: Jurisdiction; type: BillType; number: number; snippet: string; index: number }`
  - `findBillCandidates(text: string): Candidate[]` — scans the whole text; `snippet` is the sentence containing the match plus the next sentence, at most 400 characters; dedupes by `jurisdiction+type+number` keeping the first; returns at most 10 in text order.

- [ ] **Step 1:** Write tests:
  - Federal forms found: `H.R. 1234`, `HR 1234`, `H. R. 1234`, `H.R.1234`, `S. 456`, `S.456`, `H.Res. 7`, `S.J.Res. 3`, `H.Con.Res. 14` → correct type and number.
  - Wisconsin forms found: `AB 50`, `SB 12`, `Assembly Bill 50`, `Senate Bill 12`, `AJR 4`.
  - `dedupes repeated citations`: three mentions of `H.R. 2` → one candidate.
  - `caps at 10 candidates`: 15 distinct numbers → 10.
  - No candidates for: "the Buffalo Bills won", "Bill Smith said", "a bill to cap insulin", "S. Smith", "Section 5", "HR department", "AB 5 jeans" is a candidate (kind wi) — dropping it is the model's job, not the pattern's.
  - `scans a 300k-character page in under 200 ms` (measure with `performance.now()`).
- [ ] **Step 2:** Run; expect FAIL.
- [ ] **Step 3:** Implement with one regular expression per family; snippet by sentence split on `. ! ?` followed by whitespace.
- [ ] **Step 4:** Run; expect PASS.
- [ ] **Step 5 (browser check):** `pnpm vitest --ui`, candidates suite green.
- [ ] **Step 6:** Commit `feat(core): find bill-number candidates in article text`.

### Task 4: Congress and session from dates

**Files:** Create `packages/core/src/dates.ts`; Test `packages/core/test/dates.test.ts`

**Interfaces:**
- Produces:
  - `congressForDate(d: Date): number` — a Congress starts Jan 3 of an odd year; 119th = Jan 3, 2025 to Jan 2, 2027.
  - `wiSessionForDate(d: Date): number` — the odd year that starts the biennium.
  - `parsePublishDate(meta: { published?: string; dateline?: string }): Date | null` — ISO first, then common dateline forms ("Nov. 19, 2026", "November 19, 2026").
  - `resolveDefault(publishDate: Date | null, now: Date): { congress: number; wiSession: number; assumed: true }`

- [ ] **Step 1:** Tests: `congressForDate(new Date('2025-01-03'))===119`, `('2025-01-02')===118`, `('2026-11-28')===119`, `('2023-06-01')===118`; `wiSessionForDate(new Date('2026-03-23'))===2025`; `parsePublishDate({published:'2024-04-10T12:00:00Z'})` → that date; `parsePublishDate({dateline:'Nov. 19, 2026'})` → 2026-11-19; garbage → `null`; `resolveDefault(null, new Date('2026-11-28'))` → `{congress:119, wiSession:2025, assumed:true}`.
- [ ] **Step 2:** Run; FAIL. **Step 3:** Implement. **Step 4:** Run; PASS.
- [ ] **Step 5 (browser check):** dates suite green in `pnpm vitest --ui`.
- [ ] **Step 6:** Commit `feat(core): congress and session from publish date`.

### Task 5: Privacy ledger module

**Files:** Create `packages/core/src/ledger.ts`; Test `packages/core/test/ledger.test.ts`

**Interfaces:**
- Produces:
  - `type Where = 'on-device' | 'cloud' | 'lookup' | 'account'`
  - `type Door = 'private' | 'public' | 'none'`
  - `interface LedgerRow { id: string; at: number; task: string; where: Where; door: Door; sent: string }`
  - `interface LedgerStore { read(): Promise<LedgerRow[]>; write(rows: LedgerRow[]): Promise<void> }`
  - `memoryStore(): LedgerStore`, `chromeStorageStore(key = 'ledger'): LedgerStore`, `localStorageStore(key = 'ledger'): LedgerStore`
  - `createLedger(store: LedgerStore): { append(row: Omit<LedgerRow,'id'|'at'>): Promise<LedgerRow>; list(): Promise<LedgerRow[]>; totals(): Promise<{ onDevice: number; cloud: number; lookups: number; articleTextSent: number }>; clear(): Promise<void> }`
  - `fromInferenceSource(src: string | undefined): Where` — `'on_device'` → `'on-device'`, `'in_cloud'` → `'cloud'`, anything else throws.
  - `type Ledger = ReturnType<typeof createLedger>`

- [ ] **Step 1:** Tests: append then list returns newest first; `totals()` counts by `where` (account rows not counted); `articleTextSent` counts rows with `door === 'private' && where !== 'on-device'` and is `0` for normal use but `1` if such a row is appended (proves the number is computed, not hard-coded); `clear()` empties; `fromInferenceSource('on_device')==='on-device'`; `fromInferenceSource(undefined)` throws.
- [ ] **Step 2:** Run; FAIL. **Step 3:** Implement (`chromeStorageStore` uses `chrome.storage.local`; keep the last 5,000 rows). **Step 4:** Run; PASS.
- [ ] **Step 5 (browser check):** ledger suite green in `pnpm vitest --ui`.
- [ ] **Step 6:** Commit `feat(core): privacy ledger with computed totals`.

### Task 6: AI module with guard and two doors

**Files:**
- Create: `packages/ai/src/guard.ts`, `packages/ai/src/private.ts`, `packages/ai/src/public.ts`, `packages/ai/src/config.ts`, `packages/ai/src/index.ts`
- Test: `packages/ai/test/guard.test.ts`, `packages/ai/test/doors.test.ts` (mock `firebase/ai` with `vi.mock`)

**Interfaces:**
- Consumes: `createLedger`, `fromInferenceSource` (Task 5)
- Produces:
  - `type ModelStatus = 'no-interface' | 'unavailable' | 'downloadable' | 'downloading' | 'available'`
  - `getModelStatus(): Promise<ModelStatus>` — calls `LanguageModel.availability({ expectedInputs:[{type:'text',languages:['en']}], expectedOutputs:[{type:'text',languages:['en']}] })`
  - `class OnDeviceUnavailableError extends Error { status: Exclude<ModelStatus,'available'> }`
  - `assertOnDeviceReady(): Promise<void>` — throws `OnDeviceUnavailableError` unless status is `available`
  - `prepareModel(onProgress: (fraction: number) => void): Promise<void>` — guard requires status not `no-interface`/`unavailable`, then `model.initializeDeviceModel(onProgress)`
  - `initAi(deps: { app: FirebaseApp; ledger: Ledger; config: AiConfig }): void`
  - `interface AiConfig { promptCheckCandidate: string; promptTitleFit: string; promptSummaryCard: string; promptSummaryPage: string; summaryCharCutoff: number; cloudModelName: string }`, `DEFAULT_AI_CONFIG: AiConfig` with `summaryCharCutoff: 24000`, `cloudModelName: 'gemini-3.5-flash-lite'`
  - Private door (`private.ts`):
    - `checkCandidate(input: { raw: string; snippet: string; dateline?: string }): Promise<{ isBill: boolean; jurisdiction: 'US' | 'Wisconsin' | 'other state' | 'unclear'; congressOrSession: number | null }>`
    - `checkTitleFit(input: { snippet: string; officialTitle: string }): Promise<'fits' | 'does not fit' | 'unsure'>`
  - Public door (`public.ts`):
    - `class TooLongError extends Error {}`
    - `summarizeOfficial(input: { text: string; length: 'card' | 'page' }): Promise<{ text: string; where: 'on-device' }>` — throws `TooLongError` when `text.length > config.summaryCharCutoff`
  - Every function above appends one ledger row with `where` from `fromInferenceSource(result.response.inferenceSource)`, `door` `'private'` or `'public'`, `sent: 'Nothing'`.

- [ ] **Step 1:** Fetch Context7 docs for Firebase AI Logic hybrid web (`InferenceMode`, `onDeviceParams.createOptions`, `onDeviceParams.promptOptions.responseConstraint`, `Schema.enumString`, `initializeDeviceModel`, `inferenceSource`) at firebase 13.4.0.
- [ ] **Step 2:** Write guard tests: with `globalThis.LanguageModel` deleted, `assertOnDeviceReady()` rejects with status `'no-interface'` and the mocked `generateContent` is never called; `refuses while downloading` (availability `'downloading'` → rejects, `generateContent` not called); `'available'` resolves.
- [ ] **Step 3:** Write door tests: `checkCandidate` returns parsed JSON and appends a row `{where:'on-device', door:'private'}`; if the mocked response's `inferenceSource` is `'in_cloud'` the function throws and the row has `where:'cloud'` (so the ledger would expose a leak); `summarizeOfficial` with text longer than 24,000 characters throws `TooLongError` without calling the SDK; `private.ts` source contains no `ONLY_IN_CLOUD`, `PREFER_` or `inCloudParams` (read the file in the test and assert).
- [ ] **Step 4:** Run; FAIL. **Step 5:** Implement: one `ONLY_ON_DEVICE` model instance per prompt shape, created with `getGenerativeModel(ai, { mode: InferenceMode.ONLY_ON_DEVICE, onDeviceParams: { createOptions, promptOptions: { responseConstraint } } })`; `getAI(app, { backend: new GoogleAIBackend() })`. **Step 6:** Run; PASS.
- [ ] **Step 7 (browser check):** `pnpm vitest --ui`, both ai suites green.
- [ ] **Step 8:** Commit `feat(ai): guarded on-device doors with ledger rows`.

### Task 7: Bill records: normalise, stage, fit gates

**Files:**
- Create: `packages/core/src/record.ts`, `packages/core/src/stage.ts`, `packages/core/src/fit.ts`
- Test: `packages/core/test/record.test.ts`, `stage.test.ts`, `fit.test.ts`

**Interfaces:**
- Produces:
  - `interface BillAction { date: string; text: string; code: string | null; classification: string[]; chamber: string | null }`
  - `interface BillRecord { billId: string; jurisdiction: Jurisdiction; congressOrSession: number; displayNumber: string; title: string; sponsor: { name: string; party: string | null; state: string | null; district: string | null; url: string | null } | null; cosponsorCount: number | null; originChamber: 'House' | 'Senate' | 'Assembly' | null; actions: BillAction[]; latestAction: { date: string; text: string } | null; lawNumber: string | null; summaryText: string | null; officialUrl: string; sessionEnded: boolean; source: 'congress.gov' | 'openstates'; fetchedAt: number }`
  - `fromCongressGov(bill: unknown, actions: unknown, summaries: unknown, cosponsors: unknown): BillRecord` — summary is the last item of `summaries[]` with HTML stripped; `officialUrl` from `bill.legislationUrl`
  - `fromOpenStates(bill: unknown, sessionEndDate: string | null, now: Date): BillRecord` — `officialUrl` from the first `sources[].url` on `docs.legis.wisconsin.gov`; summary from `abstracts[0].abstract` or `null`
  - `interface StageResult { reached: 0 | 1 | 2 | 3 | 4; outcome: 'law' | 'vetoed' | 'failed' | null }` (0 Introduced, 1 Committee, 2 First chamber, 3 Second chamber, 4 Became law)
  - `stageFromRecord(r: BillRecord): StageResult` — federal: law number → 4/law; LoC codes `1010`→1, `8000`/`17000`→ chamber passed, `28000`→3, `E30000`/`E40000`/`36000`→4/law; uncoded actions matched against the phrases in spec 7.3; first/second chamber mapped from `originChamber`; highest reached wins. Wisconsin: Open States classifications (`referral-committee`→1, `passage` by origin chamber→2, by other→3, `executive-signature`/`became-law`→4/law, `failure`→outcome failed, `executive-veto`→vetoed).
  - `isPlaceholder(r: BillRecord): boolean` — title matches `/^reserved for/i` or `actions.length === 0`
  - `titleSharesKeyword(articleName: string, officialTitle: string): boolean` — case-insensitive overlap of words of 4+ letters minus stop words (`act`, `bill`, `the`, `and`, `for`, `with`, `that`)
- Consumes: fixtures from Task 1.

- [ ] **Step 1:** Tests:
  - `fromCongressGov` on the H.R. 1 fixtures: `billId 'us-119-hr-1'`, `lawNumber '119-21'`, sponsor name contains `Arrington`, `officialUrl 'https://www.congress.gov/bill/119th-congress/house-bill/1'`, `summaryText` has no `<`.
  - `sponsor null when absent`: `fromOpenStates` on the AB 50 fixture → `sponsor === null`, `latestAction.text` `'Failed to pass pursuant to Senate Joint Resolution 1'`, `sessionEnded === true` given session end `'2026-05-25'` and now `2026-11-28`, `summaryText === null`.
  - `stageFromRecord` H.R. 1 → `{reached:4, outcome:'law'}`; AB 50 → `outcome:'failed'`.
  - A synthetic federal record whose only Senate passage action has `code: null` and text `'Passed Senate with an amendment by Yea-Nay Vote. 51 - 50.'` → `reached` at least 3 when origin is House.
  - `isPlaceholder` true for the `congress-hr2-119.json` record.
  - `titleSharesKeyword('Secure the Border Act', 'Secure the Border Act of 2023') === true`; `('Insulin Price Cap Act','An act to provide for reconciliation') === false`.
- [ ] **Step 2:** Run; FAIL. **Step 3:** Implement. **Step 4:** Run; PASS.
- [ ] **Step 5 (browser check):** record, stage and fit suites green in `pnpm vitest --ui`.
- [ ] **Step 6:** Commit `feat(core): normalise official records and compute stage`.

### Task 8: `lookupBill` and `mintSignInPass` functions

Requires P1 (Blaze) for deploy; tests run on the emulator before that.

**Files:**
- Create: `functions/src/lookupBill.ts`, `functions/src/mintSignInPass.ts`, `functions/src/upstream.ts`, `functions/src/index.ts`
- Test: `functions/test/lookupBill.test.ts` (upstream `fetch` mocked; Firestore emulator for the cache)

**Interfaces:**
- Consumes: `parseBillId`, `fromCongressGov`, `fromOpenStates`, `BillRecord` (Tasks 2, 7). Functions bundle `@sidebar/core` with esbuild into `functions/lib` so deploy needs no workspace link (my call).
- Produces:
  - Callable `lookupBill(data: { billId: string }) => BillRecord`; errors `invalid-argument` (bad ID), `unauthenticated`, `not-found`, `unavailable` (upstream 429 or 5xx or timeout after 10 s).
  - Cache: `bills/{billId}` stores the `BillRecord`; reused when `fetchedAt` is under 6 hours old.
  - Callable `mintSignInPass() => { token: string }` from `getAuth().createCustomToken(request.auth.uid)`.
  - Secrets: `CONGRESS_API_KEY`, `OPENSTATES_API_KEY` via `defineSecret`.

- [ ] **Step 1:** Fetch Context7 docs for `firebase-functions` v2 `onCall` with `secrets` and `defineSecret`, `firebase-admin` `createCustomToken`, and the Functions emulator; use the Firebase agent skills for project wiring.
- [ ] **Step 2:** Tests: bad ID `'us-118-hr-2; x'` → `invalid-argument` with no `fetch` call; unauthenticated → `unauthenticated`; `maps 429 and 5xx to unavailable`; a cached record 1 hour old is returned without `fetch`; a cached record 7 hours old triggers `fetch`; a Congress.gov 404 → `not-found`; Wisconsin IDs call `https://v3.openstates.org/bills` with `jurisdiction=wi`, `session`, `identifier` (`'AB 50'`), `include=actions,sponsorships,abstracts,sources`; no key appears in any thrown error message.
- [ ] **Step 3:** Run; FAIL. **Step 4:** Implement. **Step 5:** Run; PASS.
- [ ] **Step 6:** Ask Tarik before this step. Set secrets from `.env.local` without echoing: `npx -y firebase-tools@latest functions:secrets:set CONGRESS_API_KEY --data-file <(grep ^CONGRESS_API_KEY= .env.local | cut -d= -f2-)` and the same for `OPENSTATES_API_KEY`. Grant the functions service account `roles/iam.serviceAccountTokenCreator` (needed by `createCustomToken`). Deploy: `npx -y firebase-tools@latest deploy --only functions`.
- [ ] **Step 7 (browser check):** In the Firebase console, Functions lists `lookupBill` and `mintSignInPass` as healthy; Firestore shows `bills/us-119-hr-1` after one call from the emulator UI or Task 10.
- [ ] **Step 8:** Commit `feat(functions): official record lookup with cache and sign-in pass`.

### Task 9: Firestore rules

Requires P3 (Java).

**Files:** Create `firestore.rules`, `firestore.indexes.json`; Test `rules-test/rules.test.ts` (with `@firebase/rules-unit-testing`)

**Interfaces:**
- Produces the access model in spec 8.5.

- [ ] **Step 1:** Dispatch the `firebase:firestore-rules-author` agent with spec section 8.5 and the bill ID pattern from Task 2. Fetch Context7 docs for `@firebase/rules-unit-testing`.
- [ ] **Step 2:** Tests: owner can create `users/u1/docket/us-119-hr-1` with exactly the four fields and `savedAt == request.time`; create with an extra `articleTitle` field → denied; `billId` not equal to doc ID → denied; `billId` `'us-119-hr-1; x'` → denied; user u2 reading u1's docket → denied; signed-in read of `bills/us-119-hr-1` → allowed; any client write to `bills/...` → denied; unauthenticated read anywhere → denied; anonymous user counts as signed in.
- [ ] **Step 3:** Run with `npx -y firebase-tools@latest emulators:exec --only firestore "pnpm vitest run rules-test"`. Expected: PASS for the rules the agent wrote; fix and rerun until green.
- [ ] **Step 4:** Deploy: `npx -y firebase-tools@latest deploy --only firestore:rules`.
- [ ] **Step 5 (browser check):** Firestore > Rules tab in the console shows the deployed rules with today's timestamp.
- [ ] **Step 6:** Commit `feat: firestore rules that accept only bill IDs in the docket`.

### Task 10: Side panel: setup layer and bill cards

Requires P2 and P4. Use the `chrome-extensions` skill throughout.

**Files:**
- Create: `apps/extension/src/firebase.ts` (app, Auth from `firebase/auth/web-extension`, Remote Config), `apps/extension/src/panel/App.tsx`, `ModelStatusChip.tsx`, `BillCard.tsx`, `PanelStates.tsx`, `readPage.ts`, `pipeline.ts`
- Create: `packages/ui/src/Badge.tsx` (On-device / Cloud / Lookup, word plus colour role)
- Test: `apps/extension/test/pipeline.test.ts` (AI and lookup mocked)

**Interfaces:**
- Consumes: Tasks 2–8.
- Produces:
  - `readPage(tabId: number): Promise<{ text: string; published?: string; dateline?: string; title: string }>` via `chrome.scripting.executeScript`
  - `runPipeline(page, deps): Promise<{ cards: BillRecord[]; dropped: number }>` implementing spec 7.1 steps 2–5: candidates → `checkCandidate` (drop unless `isBill` and jurisdiction `US` or `Wisconsin`) → `formatBillId` with stated or default Congress/session → `lookupBill` → `isPlaceholder` / `titleSharesKeyword` (when the snippet names an act) / `checkTitleFit` must be `'fits'` → one retry with `congressOrSession - 1` (federal) or `- 2` (Wisconsin) when the number was assumed.
  - Remote Config keys with in-code defaults: `prompt_check_candidate`, `prompt_title_fit`, `prompt_summary_card`, `prompt_summary_page`, `summary_char_cutoff` (24000), `cloud_model_name` (`gemini-3.5-flash-lite`).
  - Ledger rows for `lookupBill` (`where:'lookup'`, `sent:'Bill number: H.R. 2, 118th. Sidebar's server then asked Congress.gov for this bill.'`), anonymous sign-in and Remote Config fetch (`where:'account'`).

- [ ] **Step 1:** Fetch Context7 docs: Firebase Auth `web-extension` entry point and `signInAnonymously`, Remote Config web (`fetchAndActivate`, `defaultConfig`, `minimumFetchIntervalMillis`), `httpsCallable`, HeroUI v3 Card/Chip/Button/Skeleton/Alert/ProgressBar, React 19.
- [ ] **Step 2:** Pipeline tests: the spike's H.R. 2 article text (a fixture: two paragraphs naming "H.R. 2" in 2023 context) never yields the 119th placeholder; `'AB 5'` with `checkCandidate` returning `'other state'` yields no card; a candidate whose `checkTitleFit` is `'unsure'` is dropped; an article with no candidates yields `cards: []`; `lookupBill` rejecting with `unavailable` yields an error result for that number (not a dropped card); `offline shows on-device results and queues nothing` (with `navigator.onLine` false, no `lookupBill` call, state `'offline'`).
- [ ] **Step 3:** Run; FAIL. **Step 4:** Implement pipeline and UI: chip states from spec 7.5 (Not downloaded → button "Get the on-device model" calling `prepareModel`; Downloading NN%; Getting ready when progress reaches 1 but status is not yet `available`; Ready; "Sidebar needs Google Chrome" for `no-interface`; "This computer cannot run the on-device model" for `unavailable`); primary button "Read this article"; skeleton plus "Reading this article on your device…" within 200 ms; empty state "No bill number found in this story" with "Nothing was sent from this page."; under 200 characters of page text → "Sidebar could not read this page. Select the text and try again."; lookup error card "Could not reach the official record. Your article was not sent anywhere." with Retry; offline "You are offline. Sidebar can still read this article." Card fields per spec 7.1 step 6; card summary via `summarizeOfficial({length:'card'})`, omitted on `TooLongError` or guard refusal; footer "Sent from this page: …" from the ledger rows of this run. No "use cloud" button anywhere. Export `ModelStatusChip` from `packages/ui` so the docket, bill and ledger pages show it in their header (spec 7.5). **Step 5:** Run tests; PASS.
- [ ] **Step 6 (browser check):** Load the build in Google Chrome. On `https://www.congress.gov/bill/119th-congress/house-bill/1` and on one real news story citing a current bill, a card appears with the On-device badge, correct stage and the "Official record" link. On a Buffalo Bills story: "No bill number found in this story". In another Chromium browser: "Sidebar needs Google Chrome".
- [ ] **Step 7:** Update `CHROMEWEBSTORE.md` permissions and privacy sections. Commit `feat(extension): side panel bill cards with model status`.

### Task 11: Save to docket and the docket page

**Files:**
- Create: `packages/ui/src/docket/{DocketPage.tsx, ChangedStrip.tsx, useDocket.ts}`, `packages/core/src/changed.ts`
- Modify: `apps/extension/src/panel/BillCard.tsx` (Save button), `apps/extension` full-tab page entry `docket.html`
- Test: `packages/core/test/changed.test.ts`, `packages/ui/test/useDocket.test.ts`

**Interfaces:**
- Produces:
  - `saveBill(uid: string, r: BillRecord): Promise<void>` writes exactly `{ billId, savedAt: serverTimestamp(), lastSeenActionDate, lastSeenActionText }`
  - `removeBill(uid: string, billId: string): Promise<void>`
  - `changedSince(saved: { lastSeenActionDate: string | null; lastSeenActionText: string | null }, current: BillRecord): { changed: boolean; from: string | null; to: string | null }`
  - `markSeen(uid: string, r: BillRecord): Promise<void>` (updates the two `lastSeen*` fields)
  - Ledger rows: save/remove `where:'account'`, `sent:'Bill ID: us-119-hr-1'`; docket load `sent:'Request for your saved bill list'`.

- [ ] **Step 1:** Fetch Context7 docs for Firestore web modular API (`setDoc`, `serverTimestamp`, `onSnapshot`), HeroUI v3 Table.
- [ ] **Step 2:** Tests: `changedSince` true when date or text differs, false when equal, false when `latestAction` is null; optimistic save rolls back the UI state and shows "Could not save. Try again." when the write rejects.
- [ ] **Step 3:** Run; FAIL. **Step 4:** Implement. Docket rows: number, title, jurisdiction, stage (word), last action date ("Nov 19, 2026"). Strip lists changed bills "Moved: {from} → {to}, {date}". Empty state: what the docket is for and "Open a news story and click Save to docket". Opening a bill calls `markSeen`. Panel Save button changes to "Saved" at once; toast "Saved. Only the bill number was sent." **Step 5:** Run; PASS.
- [ ] **Step 6 (browser check):** Save a bill from the panel; open the extension's docket page: the bill is listed. In the Firestore console, the docket document has exactly four fields.
- [ ] **Step 7:** Commit `feat: save to docket and changed strip`.

### Task 12: Bill page

**Files:** Create `packages/ui/src/bill/{BillPage.tsx, Timeline.tsx, Sponsors.tsx, SummaryBlock.tsx}`, `apps/extension` full-tab entry `bill.html`; Test `packages/ui/test/SummaryBlock.test.tsx`

**Interfaces:**
- Consumes: `lookupBill`, `stageFromRecord`, `summarizeOfficial`, `TooLongError`, `OnDeviceUnavailableError`.
- Produces: route `bill.html?id={billId}` (extension) and `/bill/{billId}` (web).

- [ ] **Step 1:** Fetch Context7 docs for HeroUI v3 Card and Link, and React 19 data loading if used. No tabs: the must-have bill page is Overview only.
- [ ] **Step 2:** Tests for `SummaryBlock`: text under the cutoff → On-device badge and the summary; `TooLongError` → "This bill's official summary is too long to summarize on your device." plus the official-summary link and no badge; `summaryText === null` → "No official summary is available yet." plus the official link; guard refusal → official link only, no AI text.
- [ ] **Step 3:** Run; FAIL. **Step 4:** Implement: header (number, title, chamber and Congress or session, sponsor, stage, primary button "Official record"); five-stage timeline with the one-line explanations from `mockups/BillPage.dc.html`, outcome text for Failed/Vetoed/Became law, "Session ended" when `sessionEnded`; latest action word for word with date under the timeline; sponsors with party as a word, "Not listed in the official record" when null; summary block. **Step 5:** Run; PASS.
- [ ] **Step 6 (browser check):** Open H.R. 1 from the docket: stage "Became law", latest action "Became Public Law No: 119-21.", and the summary block shows the too-long message (its summary is over 100,000 characters). Open a short current bill: On-device summary appears.
- [ ] **Step 7:** Commit `feat: bill page with timeline, sponsors and on-device summary`.

### Task 13: Privacy ledger page

**Files:** Create `packages/ui/src/ledger/LedgerPage.tsx`, `apps/extension` full-tab entry `ledger.html`; Test `packages/ui/test/LedgerPage.test.tsx`

- [ ] **Step 1:** Tests: renders four totals from `totals()`; rows show Time, Task, Ran where (badge with word), What left this device; account rows appear in the list but not in totals; Clear empties the list after a confirmation; the page states "This lists every request Sidebar's code makes."
- [ ] **Step 2:** Run; FAIL. **Step 3:** Implement (layout from `mockups/Ledger.dc.html`, minus export, filters and reading trail). **Step 4:** Run; PASS.
- [ ] **Step 5 (browser check):** After reading one article and saving one bill, the extension's ledger page shows the rows and "Article text sent 0".
- [ ] **Step 6:** Commit `feat: privacy ledger page`.

### Task 14: Website copy, sign-in pass, Google sign-in, App Check, deploy

**Files:** Create `apps/web/src/{firebase.ts, App.tsx, routes.tsx, PassSignIn.tsx}`; Modify `apps/extension/src/panel/App.tsx` (link "Open on the web"); Test `apps/web/test/PassSignIn.test.tsx`

**Interfaces:**
- Consumes: `mintSignInPass`, `packages/ui` pages.
- Produces: ledger row in the extension when "Open on the web" requests a pass (`where:'account'`, `sent:'Account sign-in request'`); `https://sidebar-law.web.app/#pass={token}` handling (token read from the fragment, never sent to analytics, removed from the URL after sign-in); website ledger via `localStorageStore()` with the line "Activity from the Chrome extension is shown inside the extension."

- [ ] **Step 1:** Fetch Context7 docs: `signInWithCustomToken`, `linkWithPopup` with `GoogleAuthProvider`, App Check `ReCaptchaEnterpriseProvider` and `initializeAppCheck`. Use the Firebase agent skills to register the website app (`apps:create WEB "Sidebar web"`) and to set up reCAPTCHA Enterprise for App Check.
- [ ] **Step 2:** Tests: a fragment `#pass=abc` calls `signInWithCustomToken(auth,'abc')` once and clears the fragment; a failed pass shows "This link has expired. Open your docket from the extension again."; "Sign in with Google" calls `linkWithPopup` on the current user (keeps the uid); when the credential belongs to another account, the message says so and nothing is lost.
- [ ] **Step 3:** Run; FAIL. **Step 4:** Implement; the website bill page uses the same guarded `summarizeOfficial` and shows only the official-summary link when the guard refuses. **Step 5:** Run; PASS.
- [ ] **Step 6:** Ask Tarik, then deploy: `pnpm -F web build && npx -y firebase-tools@latest deploy --only hosting:web`.
- [ ] **Step 7 (browser check):** In Google Chrome, save a bill in the panel, click "Open on the web": `https://sidebar-law.web.app` opens signed in and shows the bill. Sign in with Google on the website, reopen the extension: same docket.
- [ ] **Step 8:** Commit `feat(web): hosted copy with sign-in pass and Google sign-in`.

### Task 15: Wisconsin cards

**Files:** Modify `functions/src/upstream.ts` (Open States path already built in Task 8), `apps/extension/src/panel/pipeline.ts`; Test `apps/extension/test/pipeline.wi.test.ts`

- [ ] **Step 1:** Run one live Open States request for an ordinary 2025 Wisconsin bill with sponsors (for example `AB 300`) from `.env.local`, save the response as `packages/core/test/fixtures/openstates-wi-2025-ab300.json` after checking it contains no key; add a `fromOpenStates` test that sponsors are mapped.
- [ ] **Step 2:** Pipeline tests: a Wisconsin story naming "Assembly Bill 50" yields `wi-2025-ab-50`; the card says "Session ended".
- [ ] **Step 3:** Run; FAIL. **Step 4:** Implement any gaps. **Step 5:** Run; PASS.
- [ ] **Step 6 (browser check):** On a Wisconsin Examiner story citing a 2025 bill, the card's stage and last action match the bill's page on `docs.legis.wisconsin.gov`.
- [ ] **Step 7:** Commit `feat: wisconsin bill cards via open states`.

### Task 16: Accessibility and states pass

- [ ] **Step 1:** For the panel, docket, bill page and ledger: keyboard-only run (Tab, Shift+Tab, Enter, Space) reaches every control with a visible focus ring; every control is at least 44 px tall; check contrast with Chrome DevTools; reduced motion turns off streaming animation.
- [ ] **Step 2:** For each screen, force each of the four states (loading, empty, error, success) and screenshot it into `docs/qa/2026-11-29/`.
- [ ] **Step 3 (browser check):** Tarik reviews the screenshot folder.
- [ ] **Step 4:** Commit `test: accessibility and four-state pass`.

### Task 17: README

**Files:** Create `README.md`

- [ ] **Step 1:** Sections: what Sidebar is (tagline); **Built with** (Context7, Firebase agent skills, `chrome-extensions` and `modern-web-guidance` skills, Claude Code, and every library with its exact version from the lockfile); **Where Firebase AI Logic runs** (table: file, function, inference mode, input) generated from `packages/ai/src` — every row `ONLY_ON_DEVICE` for the must-have; **Privacy design** (two doors, the guard and why, the ledger, rules that accept only bill IDs); **App Check** status stated exactly as spec 7.5; **Setup for judges** (Google Chrome on desktop, load unpacked, model download time, App Check debug token steps for local development without publishing a token, links); licence Apache 2.0.
- [ ] **Step 2 (browser check):** The README renders correctly on the GitHub repo page.
- [ ] **Step 3:** Commit `docs: README with built-with and AI Logic table`.

### Task 18: 20-article test plan

**Files:** Create `docs/qa/article-tests.md`, `packages/core/test/fixtures/articles/*.txt`

- [ ] **Step 1:** Choose about 20 articles per the PRD's "Test sources" table (five federal with numbers, five Wisconsin, plus the break-it cases). For each, write the expected bills and stage by hand in `article-tests.md` before running Sidebar.
- [ ] **Step 2:** Save each article's text as a fixture (local only, for rerunning).
- [ ] **Step 3:** Run Sidebar on each in Google Chrome and mark Correct / Missed / Wrong.
- [ ] **Step 4:** Fix patterns, prompts (Remote Config) or fit gates until Wrong is zero. Choose the five demo articles from those that pass every time.
- [ ] **Step 5 (browser check):** Tarik watches three of the demo articles produce correct cards.
- [ ] **Step 6:** Commit `test: 20-article accuracy run, zero wrong matches`.

### Task 19: Submission checklist

- [ ] Firebase AI Logic imported and called at runtime (point to `packages/ai`).
- [ ] App Check enabled, status described honestly in the README.
- [ ] Public GitHub repo; Apache 2.0 visible in the About section.
- [ ] `git log -p | grep -E "AIza|api_key=|OPENSTATES|LEGISCAN"` shows nothing secret; `.env.local` never committed.
- [ ] Hosted URL `https://sidebar-law.web.app` and extension install steps in the README.
- [ ] Demo video, 3 minutes or less, public on YouTube, in English, following the PRD script with the timings adjusted to the built features.
- [ ] Devpost description: how AI Logic is used, features, value; note that Firebase agent skills, Context7 and Chrome's extension skills were used with Claude Code during the submission period.
- [ ] Submitted before 2:00 PM Central, Monday Nov 30.

**Feature freeze: Sunday evening.** After it, only Tasks 16–19 and fixes.

---

## Phase 2: Should-have (each skippable, in this order)

Start a phase only when every Phase 1 task through Task 15 passes its browser check. Each phase is independent; stop at any boundary.

### Phase 2.1: Stories with no bill number: issues and related bills

**Files:** Create `packages/ai/src/private.ts` additions, `functions/src/searchBills.ts`, `apps/extension/src/panel/RelatedBills.tsx`; Tests alongside.

**Interfaces:**
- `findIssues(input: { text: string }): Promise<{ topics: string[]; jurisdiction: 'US' | 'Wisconsin' | 'unclear'; nickname: string | null; lawmakers: { name: string; chamber: 'House' | 'Senate' | 'Assembly' | null; state: string | null }[] }>` (private door; text chunked to fit the cutoff, at most 3 chunks)
- **Lawmaker shortcut (added 2026-11-28, decision 007):** callable `sponsoredBills(data: { name: string; chamber: string | null; state: string | null; jurisdiction: 'us' | 'wi' }) => { billId: string; title: string }[]`. Federal: resolve the name to a member with the Congress.gov member list (current Congress, cached in Firestore for 24 hours; match full name, then chamber and state; more than one match → return nothing rather than guess), then `GET /v3/member/{bioguideId}/sponsored-legislation` for the current Congress, at most 50. Wisconsin: Open States `/bills?jurisdiction=wi&sponsor=<name>`. These candidates are merged with the keyword search results before `rankRelated`, so a story naming its sponsor ranks against that member's own bills. Ledger row: "Lawmaker name: Bill Foster".
- Callable `searchBills(data: { keywords: string[]; jurisdiction: 'us' | 'wi' }) => { billId: string; title: string }[]` — federal via GovInfo search deduped by bill (strip the version suffix from `packageId`, e.g. `BILLS-119hr10227ih` → `us-119-hr-10227`), Wisconsin via Open States `q`; at most 10.
- `rankRelated(input: { articleExcerpt: string; candidates: { billId: string; title: string }[] }): Promise<{ billId: string; reason: string }[]>` (private door; at most 3)

- [ ] Tests: member name resolution (exact full-name match; two members with the same name → no candidates); sponsored bills mapped to bill IDs; GovInfo version dedupe; ranking drops bills the model does not keep; the section is titled "Related bills" and each card says "Related because: …"; "No pending legislation found for this story." when none; ledger row for `searchBills` shows "Keywords: …".
- [ ] Browser check: an issue story with no bill number shows up to three related bills with reasons.
- [ ] Commit `feat: related bills for stories with no bill number`.

### Phase 2.2: Cloud summary with consent (summary ladder step 2)

**Interfaces:** `summarizeOfficialInCloud(input: { text: string }): Promise<{ text: string; where: 'cloud' }>` in `public.ts` using `ONLY_IN_CLOUD` and `config.cloudModelName`; extension App Check via `CustomProvider` backed by a callable `issueAppCheckToken` (Admin SDK `appCheck().createToken(appId)`, per-user limit 20 per day); consent card stating what is sent ("the public official summary of {number}") with "Remember my choice"; setting "On-device only" hides it.
- [ ] Tests: on-device only mode never calls the cloud function; consent declined sends nothing; ledger row `where:'cloud'`, `sent:'Public official summary of H.R. 1'`; per-user limit returns `resource-exhausted`.
- [ ] Enable App Check enforcement on `lookupBill`, `mintSignInPass`, `searchBills` and Firestore once the extension provider works; update the README.
- [ ] Browser check: H.R. 1's bill page offers the cloud summary, shows the Cloud badge after consent.
- [ ] Commit `feat: cloud summary with consent and extension app check`.

### Phase 2.3: Second opinion

Reuses 2.2. Nano and cloud each return 3–5 claims as JSON from the same public summary; Nano labels each claim `both agree` / `only on-device` / `only cloud`; the bill page tab shows agreed claims first and "check the official text" for the rest. Hidden in on-device only mode. Three ledger rows per run.
- [ ] Browser check: a real bill shows at least one disagreement with both versions and a source link. Commit.

### Phase 2.4: One prepared mailer or screenshot image

`readImage(input: { file: Blob })` in the private door (JPEG/PNG only) returns claims, bill numbers and legislators; bill numbers go through the Task 10 pipeline from step 3.
- [ ] Browser check: the prepared image produces a correct card and one claim beside the official record. Commit.

### Phase 2.5: Lobbying panel for one demo bill

A one-off script (not a scheduled job) queries `https://lda.gov/api/v1/filings/?filing_specific_lobbying_issues="H.R. N"&filing_year=…` and writes matched rows to `bills/{billId}/lobbying`; the bill page shows them with the fixed note from the PRD and never sums amounts.
- [ ] Browser check: the demo bill shows at least three filings, each opening its document. Commit.

### Phase 2.6: One feed scanned on open

One hard-coded feed fetched from the extension; headline and summary of each item through `findBillCandidates` and the pipeline; one ledger row with the count ("Scanned 42 stories on your device. Sent: nothing.").
- [ ] Browser check: the count and matches appear. Commit.

### Phase 2.7: One legislator line on the card

"Sponsor of N bills this session; M has passed the House." from Congress.gov sponsored-legislation counts, worded per the PRD's legislator rules (counts and plain verbs only).
- [ ] Browser check: the line matches a hand count. Commit.
