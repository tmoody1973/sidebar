# Cloud Reading With Consent (Plan 0B) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** When the on-device model is not available, the reader can still get bill cards by approving, every time, a cloud read that says exactly what will be sent; the four no-model states match `mockups/States.dc.html`; and an "On-device only" switch turns every cloud feature off.

**Architecture:** The prompt building, answer parsing and voting now inside `packages/ai/src/private.ts` move, unchanged, into a model-free engine (`reader.ts`) that takes an `ask` function. `private.ts` gives it an ONLY_ON_DEVICE `ask`; a new file `consented.ts` gives it an ONLY_IN_CLOUD `ask` that works only with an approval object minted by the consent card's Send button. Every cloud call is a ledger row; rows of one approved step share a `group`, and "Article text sent" counts groups. An AI mode store ("device-first" | "device-only") gates every cloud path.

**Tech Stack:** TypeScript, React 19, HeroUI 3.2.8, Tailwind v4, Firebase AI Logic `firebase/ai` 3.1.0 (`InferenceMode.ONLY_IN_CLOUD`, structured output), Remote Config, Vitest + Testing Library.

**Spec:** `CLAUDE.md` rules 1–7; `docs/decisions/015-cloud-reading-with-consent.md`; `docs/decisions/020-…` (written in Task 1 from the owner's answers of 2026-11-29); `mockups/States.dc.html` (panels "Model still downloading", "Device not supported"), `mockups/PanelRelated.dc.html` lines 53–59 (amber consent card), `mockups/Settings.dc.html` lines 40–49 and 84 (AI mode row).

## Global Constraints

- Rule 1: every model call goes through `firebase/ai`. Look up the current docs (Context7, `firebase/ai` 3.1.0: hybrid `getGenerativeModel` modes, `inCloudParams`, `generationConfig.responseSchema`) before writing the cloud call; say what was checked.
- Rule 2: `private.ts` stays ONLY_ON_DEVICE. `packages/ai/test/doors.test.ts` keeps its three guards (cloud row on an unexpected cloud run; only ONLY_ON_DEVICE models from `private.ts`/`initAi`; no `ONLY_IN_CLOUD|PREFER_|inCloudParams` in `private.ts`). Article text reaches a cloud model only in `consented.ts`, only with an approval.
- Consent is asked for every step that would send article text (the read; separately "Look for related bills"). It is never stored. The saved `cloudConsent` value is never read for article text, except that `"never"` hides the cloud-reading buttons.
- "Article text sent" counts one per approval. Every call is still its own ledger row (rule 5).
- AI mode `device-only` turns off every cloud path: cloud reading, cloud summaries (`decideSummary` returns `"none"`), and their buttons. The switch built here lives in the extension (`chrome.storage.local`) and governs the panel and the extension's own pages. The website is a separate origin with its own storage: it reads `localStorageAiMode()` (default `device-first`) and gets its control with the Settings page in a later phase. Say so in the README.
- Rule 4 and the read gates are unchanged for a cloud read: numbers are found by code, checked by the model, resolved by `lookupBill`; no majority on a title fit is "unsure" (not shown). A miss is acceptable; a wrong card is not.
- On-device behaviour must not change: same prompts, same asks, same ledger task names. Gate: the 25-read set (`.superpowers/sdd/2026-11-28-on-device-voting-showcase/batch-all.js`) shows the same cards as `out-2026-11-29i.json`.
- Quota: 10 cloud model calls per minute per reader. A cloud read makes at most 7 calls and usually 3 (1 candidate ask + up to 2 lookup rounds, each with up to 3 fit rounds covering all bills at once); a cloud related search at most 4. (Corrected 2026-11-29 after reading the pipeline: the first version of this plan said 4. A read followed at once by a related search can reach 11 in the worst case; the reader then sees "The cloud read did not finish" and can try again.)
- Copy, sizes and colours come from the mockups verbatim; new copy is exactly the strings in this plan. Controls ≥ 44 px, one primary action per screen, no clickable divs.
- Amber consent card (PanelRelated l.53–59): background #FDF0E1, border 1px #F2C894, radius 12, padding 14, gap 10; title 14px/600 #7A3A05; body 13px line-height 1.45 #7A3A05; primary button #9A4A06 on white text; secondary white with 1px #C98A4B border and #7A3A05 text; both 44px, radius 8, 13px/600, side by side.

## Review Focus

1. **A cloud call without a live approval** (object literal, an approval already finished, wrong step): refused before any request, nothing written except nothing.
2. **AI mode switched to On-device only while a consent card is open or a cloud read is running:** no further cloud call starts; the card closes.
3. **A cloud read that fails part-way (quota 429, network):** the ledger still shows the approved group with what was sent; the footer says article text was sent; the panel shows an error state with Retry that asks for consent again.
4. **Model becomes available while the consent card is open:** the card is replaced by the normal Read button; nothing is sent.
5. **A saved `cloudConsent: "always"`:** never approves an article read.

---

### Task 1: Rules and decision record

**Files:** Modify `CLAUDE.md` (rule 2(a)), Create `docs/decisions/020-cloud-reading-details.md`

- [ ] **Step 1:** In `CLAUDE.md` rule 2, replace exception (a)'s condition with: "reading an article in the cloud when the on-device model is not available: still downloading, not downloaded yet, the computer cannot run it, or the browser is not Google Chrome". Add to the paragraph: "Consent is asked again for each step that sends article text (the read, and separately the related-bills search). The ledger counts one 'article text sent' per approval."
- [ ] **Step 2:** Write decision 020 in the project's decision format: consent per step; count per approval; off switch built now; four situations; the cloud model judges all bills in one ask per round because of the 10-per-minute quota (cost: side-by-side judging, gated by the 25-read set). Name who chose what (Tarik: the four answers; Claude: the engine split and the one-ask rounds). Leave "What actually happened" blank.
- [ ] **Step 3: Commit** `docs: rule 2(a) covers four no-model situations; decision 020`

### Task 2: Ledger groups and the footer sentence

**Files:** Modify `packages/core/src/ledger.ts`, `packages/core/src/sentSummary.ts`; Test `packages/core/test/ledger.test.ts`, `packages/core/test/sentSummary.test.ts`

**Interfaces — Produces:**
- `LedgerRow.group?: string`; `append` accepts it.
- `totals().articleTextSent` = number of distinct `group` values among rows with `door === "private" && where !== "on-device"`, plus the number of such rows with no `group`.
- `sentSummary(rows)`: an approved cloud step is a row with `where === "cloud" && door === "private" && group`. With at least one: the article clause is `Article text sent: yes, to the cloud with your approval.` and the word "only" is dropped from the first clause. Exact strings:
  - nothing else sent: `Sent from this page: article text, to the cloud with your approval.`
  - one bill number: `Sent from this page: the bill number. Article text sent: yes, to the cloud with your approval.`
  - keywords: `Sent from this page: topic keywords (a, b). Article text sent: yes, to the cloud with your approval.` (lawmaker IDs and bill-number combinations as today, without "only")
  - the public-summary sentence, when present, still follows.
  - A cloud + private row with NO group, and any cloud row with another non-public door, still returns `Sent from this page: see the privacy ledger.`

- [ ] **Step 1: Failing tests:** three rows of one group + one ungrouped unexpected-cloud row → `articleTextSent` 2; each string above; the fail-closed cases.
- [ ] **Step 2: Run** `npx vitest run packages/core/test/ledger.test.ts packages/core/test/sentSummary.test.ts` — Expected: new cases FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** the same command, then `npm test` — Expected: PASS.
- [ ] **Step 5: Commit** `feat(core): ledger rows can share an approval group; footer names an approved cloud read`

### Task 3: AI mode store and control

**Files:** Create `packages/ui/src/aiMode.ts`, `packages/ui/src/AiModeControl.tsx`; Modify `packages/ui/src/consent.ts`, `packages/ui/src/index.ts`, every `decideSummary` caller (`apps/extension/src/panel/BillCard.tsx`, `apps/extension/src/pages/bill.tsx`, `apps/web/src/main.tsx` and the shared bill page); Test `packages/ui/test/aiMode.test.ts`, `packages/ui/test/AiModeControl.test.tsx`, `packages/ui/test/consent.test.ts`

**Interfaces — Produces:**
- `type AiMode = "device-first" | "device-only"`; `interface AiModeStore { get(): Promise<AiMode>; set(m: AiMode): Promise<void> }`; `localStorageAiMode()`, `chromeStorageAiMode()`; storage key `"aiMode"`; default `"device-first"`; an unknown stored value reads as `"device-only"` (fail closed).
- `decideSummary(input: { reason: CloudReason; consent: CloudConsent; mode: AiMode })`: with `mode === "device-only"` and a non-null reason → `"none"`.
- `AiModeControl({ value, onChange }: { value: AiMode; onChange: (m: AiMode) => void })`: the Settings row markup (label `AI mode`, help `On-device only turns off every cloud feature.`, `role="group" aria-label="AI mode"`, two `aria-pressed` buttons `On-device only` / `On-device first`; selected: border #1F4FD8, background #E3ECFF, text #163BA6, weight 600; unselected: border #D0D5DD, white, #344054, weight 500; min-height 44px, padding 0 14px, radius 8, 13px).

- [ ] **Step 1: Failing tests** for the store (default, round trip, unknown value), `decideSummary` with both modes, the control (pressed state, click calls `onChange`).
- [ ] **Step 2: Run** `npx vitest run packages/ui/test` — Expected: FAIL.
- [ ] **Step 3: Implement**; pass the stored mode at every `decideSummary` call site.
- [ ] **Step 4: Run** `npm test && npm run typecheck` — Expected: PASS.
- [ ] **Step 5: Commit** `feat(ui): AI mode store and control; On-device only turns off cloud summaries`

### Task 4: Model-free reader engine (no behaviour change)

**Files:** Create `packages/ai/src/reader.ts`; Modify `packages/ai/src/private.ts`; Test `packages/ai/test/reader.test.ts`, `packages/ai/test/doors.test.ts`

**Interfaces — Produces:**
- `type Ask = (input: { prompt: string; schema: unknown; task: string }) => Promise<string>`
- `interface Reader { checkCandidates; checkTitleFits; findIssues; judgeRelatedMany }` with exactly today's exported signatures from `private.ts`.
- `makeReader(ask: Ask, opts: { fitsPerAsk: "one" | "all" }): Reader`. `"one"` is today's behaviour (one bill per title-fit question, up to 3 rotated asks each). `"all"` puts every open bill in each round's single question (numbered items, answer keys `bill1..`), same settle rule (two agreeing answers; third round only for unsettled; no majority = unsure).
- `private.ts` keeps its four exports, built as `makeReader(onDeviceAsk, { fitsPerAsk: "one" })`, where `onDeviceAsk` is today's `runOnDevice(onDeviceModel(ai, schema), prompt, task, "private")`.

- [ ] **Step 1: Failing tests:** `reader.test.ts` drives `makeReader` with a fake `ask` — prompts for `checkCandidates` and `"one"` fits equal today's prompts character for character (copy the expected strings from the current `doors.test.ts` cases); `"all"` asks once per round with every open bill and settles per bill; `reader.ts` source contains no `getGenerativeModel` and no `InferenceMode`.
- [ ] **Step 2: Run** `npx vitest run packages/ai/test` — Expected: new file FAILS (module missing); `doors.test.ts` still PASSES.
- [ ] **Step 3: Move** the prompt building, parsing and voting into `reader.ts`; `private.ts` supplies the on-device `ask`. No prompt text, task name or ask count changes.
- [ ] **Step 4: Run** `npm test && npm run typecheck && (cd apps/extension && npm run build)` — Expected: PASS, every existing `doors.test.ts` assertion untouched.
- [ ] **Step 5: Commit** `refactor(ai): reader engine without a model; private door supplies the on-device ask`

### Task 5: The consented cloud reader

**Files:** Create `packages/ai/src/consented.ts`; Modify `packages/ai/src/index.ts`, `packages/ai/src/state.ts`, `packages/ai/src/config.ts`, `apps/extension/src/firebase.ts`, `apps/web/src/firebase.ts` (init deps and Remote Config key); Test `packages/ai/test/consented.test.ts`

**Interfaces — Consumes:** `makeReader`, `Ask` (Task 4); `LedgerRow.group` (Task 2); `AiMode` (Task 3).
**Produces:**
- `AiConfig.cloudReadModelName: string` (default equal to `cloudModelName`'s default; Remote Config key `cloud_read_model_name`).
- `initAi(deps)` gains `cloudAllowed: () => Promise<boolean>` (the app passes `async () => (await aiModeStore.get()) === "device-first"`).
- `interface CloudApproval { readonly id: string; readonly step: "read" | "related" }`
- `approveCloudStep(step: "read" | "related", describes: string): CloudApproval` — the only way to mint one; `describes` is the exact text shown to the reader about what will be sent.
- `cloudReader(approval: CloudApproval): Reader` = `makeReader(cloudAsk, { fitsPerAsk: "all" })`; `finishCloudStep(approval): void` revokes it.
- `class CloudNotApprovedError extends Error`.
- `cloudAsk`: refuses (throws `CloudNotApprovedError`, sends nothing, writes nothing) unless the approval was minted here and not finished, and `cloudAllowed()` is true; creates a new model per call with `mode: InferenceMode.ONLY_IN_CLOUD`, `inCloudParams: { model: config.cloudReadModelName, generationConfig: { responseMimeType: "application/json", responseSchema: schema } }` (confirm the exact option names in the docs); appends one row per call: `{ task, where: <from inferenceSource>, door: "private", group: approval.id, sent }` where `sent` is `describes` on the group's first row and `Part of the same approved cloud step.` after; on a thrown error appends the row as `where: "cloud"` with ` The cloud model returned an error.` added, then rethrows.

- [ ] **Step 1: Failing tests** (fake `getGenerativeModel` as in `doors.test.ts`): a forged or finished approval sends nothing; `cloudAllowed() === false` sends nothing; an approved `checkCandidates` + two-bill `checkTitleFits` makes 1 + 2 calls, all `only_in_cloud`, rows share one group, `totals().articleTextSent === 1`, first row's `sent` equals `describes`; an error still writes the row; `consented.ts` is the only file under `packages/ai/src` that both imports `makeReader` and mentions `ONLY_IN_CLOUD`.
- [ ] **Step 2: Run** `npx vitest run packages/ai/test/consented.test.ts` — Expected: FAIL (module missing).
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** `npm test && npm run typecheck` — Expected: PASS.
- [ ] **Step 5: Commit** `feat(ai): cloud reader that works only with an approval from the consent card`

### Task 6: Consent card and the four no-model states

**Files:** Create `apps/extension/src/panel/ArticleCloudConsent.tsx`, `apps/extension/src/panel/NoModelStates.tsx`; Modify `apps/extension/src/panel/App.tsx`, `apps/extension/src/panel/StateCard.tsx` (progress label, foot stays the caller's); Test `apps/extension/test/ArticleCloudConsent.test.tsx`, `apps/extension/test/NoModelStates.test.tsx`

**Interfaces — Consumes:** `approveCloudStep`, `CloudApproval` (Task 5); `AiMode` (Task 3).
**Produces:**
- `ArticleCloudConsent({ step, onSend, onStay }: { step: "read" | "related"; onSend: (a: CloudApproval) => void; onStay: () => void })`. Exact copy:
  - read — title `Use the cloud for this article?`; body `The on-device model is not ready on this computer. To find the bills in this story, Sidebar would send the sentences that mention a bill number, plus the headline and dateline, to Google's Gemini model in the cloud. Your profile and notes stay here. Sidebar asks every time.`
  - related — title `Use the cloud to look for related bills?`; body `To find this story's topic, Sidebar would send the headline and the first 6,000 characters of this article to Google's Gemini model in the cloud. Your profile and notes stay here. Sidebar asks every time.`
  - buttons `Send article text` (primary, amber) and `Stay on-device`. Send calls `approveCloudStep(step, <the body text above>)` and passes the approval to `onSend`. No checkbox.
- `NoModelStates({ status, progress, mode, consentNever, waiting, onGetModel, onWait, onUseCloud })` renders one `StateCard` plus a foot line (12px #475467, pinned above the links footer):

| status | title | body | primary | secondary | foot |
|---|---|---|---|---|---|
| downloading | `The on-device model is downloading (62%)` (no parentheses while 0) | `This happens once and takes a few minutes. You can wait, or use the cloud for this article only.` | `Wait for download` | `Use cloud for this article` | `Using the cloud would send this article's text. Nothing is sent unless you choose it.` |
| preparing | `Getting the model ready` | `This takes a minute or two after the download.` | none | `Use cloud for this article` | same as downloading |
| downloadable | `Get the on-device model` | `Sidebar reads articles with a model that runs on this computer. It downloads once (about 4 GB) and takes a few minutes.` | `Get the on-device model` | `Use cloud for this article` | same as downloading |
| unavailable | `This computer cannot run the on-device model` | `You can still use Sidebar with the cloud model. It will ask before sending any article text.` | `Continue with cloud` | `Learn what is needed` (link) | `On-device needs Chrome 139 or later on a desktop or laptop.` |
| no-interface | `Sidebar needs Google Chrome` | `The on-device model is only available in Google Chrome on a desktop or laptop. You can still use Sidebar with the cloud model. It will ask before sending any article text.` | `Continue with cloud` | `Learn what is needed` (link) | same as unavailable |

  - Progress bar (downloading only): `role="img"`, `aria-label="Download 62 percent complete"`, 8px tall, track #E4E7EC, fill #1F4FD8.
  - When `mode === "device-only"` or `consentNever`: no cloud button; unavailable and no-interface bodies end with `Sidebar is set to On-device only, so it will not use the cloud.` (mode) and keep `Learn what is needed`; foot `Nothing has been sent.`
  - After `Wait for download`: the button is gone and the body gains `Sidebar will read this article when the download finishes.`
  - `Learn what is needed` opens Chrome's built-in AI hardware requirements page in a new tab; find it on developer.chrome.com (Built-in AI, requirements for the Prompt API / Gemini Nano), confirm with a real request that the page loads and lists the hardware requirements, and record the URL in the report. If no such page can be confirmed, link to the README's requirements section on GitHub instead and say so.

- [ ] **Step 1: Failing tests** for every row of the table, both hidden-button cases, the waiting variant, the progress label, and the consent card (copy, Send mints an approval and calls `onSend`, Stay calls `onStay`, no checkbox).
- [ ] **Step 2: Run** `npx vitest run apps/extension/test/NoModelStates.test.tsx apps/extension/test/ArticleCloudConsent.test.tsx` — Expected: FAIL.
- [ ] **Step 3: Implement**; replace App.tsx's inline status `Message` blocks with `NoModelStates`.
- [ ] **Step 4: Run** `npm test && npm run typecheck` — Expected: PASS.
- [ ] **Step 5: Commit** `feat(panel): no-model states match the States mockup; consent card for article text`

### Task 7: Wire the cloud read, the related step and the AI mode switch into the panel

**Files:** Modify `apps/extension/src/panel/App.tsx`, `apps/extension/src/firebase.ts`; Test `apps/extension/test/App.test.tsx`

**Interfaces — Consumes:** Tasks 2, 3, 5, 6.
**Produces (behaviour):**
- `Use cloud for this article` / `Continue with cloud` → the read consent card replaces the state card. `Stay on-device` returns to the state card. `Send article text` → loading → `runPipeline(page, { ...cloudReader(approval), lookupBill, online, now })` → results; `finishCloudStep(approval)` in a `finally`.
- A finished cloud read keeps `via: "cloud"` in the view. Its `Look for related bills` shows the related consent card first, then `findRelated` with the cloud reader's `findIssues` / `judgeRelatedMany` under a new approval.
- Offline at the moment of Send: state card title `You are offline`, body `The cloud model needs a connection, and the on-device model is not ready on this computer. Nothing has been sent.`, primary `Retry`.
- A cloud read that throws: state card title `The cloud read did not finish`, body `Sidebar could not finish reading this article with the cloud model. The privacy ledger shows what was sent.`, primary `Try again` (opens the consent card again).
- `Wait for download` sets a waiting flag; when the status becomes `available` the panel reads the open tab on the device.
- If the model becomes available, or AI mode becomes `device-only`, while a consent card is open, the card closes and nothing is sent.
- Footer links row gains `Settings`; it shows a card with `AiModeControl` (and a `Done` button) above the footer; changing it writes the store and re-renders the states.
- `initAi` receives `cloudAllowed`; the Remote Config map gains `cloud_read_model_name`.

- [ ] **Step 1: Failing App-level tests** (module mocks as today, `getModelStatus` → `unavailable`): consent then cards, with the footer `Sent from this page: the bill number. Article text sent: yes, to the cloud with your approval.`; Stay sends nothing and `approveCloudStep` is never called; related step asks again; a saved `cloudConsent: "always"` still shows the consent card; `device-only` shows no cloud button; switching AI mode to On-device only while the consent card is open closes it and `approveCloudStep` is never called; a cloud read that fails part-way shows the error state and the footer still says article text was sent; model turning available closes the card; `Wait for download` then `available` starts an on-device read.
- [ ] **Step 2: Run** `npx vitest run apps/extension/test/App.test.tsx` — Expected: new cases FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** `npm test && npm run typecheck && (cd apps/extension && npm run build) && (cd apps/web && npm run build)` — Expected: PASS.
- [ ] **Step 5: Commit** `feat(panel): cloud read and related search behind per-step consent; AI mode switch`

### Task 8: Check in Chrome, accuracy gate, README

**Files:** Modify `README.md` ("Two doors" paragraph, "Where Firebase AI Logic runs" table, setup note); `docs/LEARNING-LOG.md`

- [ ] **Step 1:** In the real panel, force each status by overriding `LanguageModel.availability` in the test panel only. Screenshot the four states at 360 px and 400 px against `mockups/States.dc.html`; the consent card against `mockups/PanelRelated.dc.html` l.53–59.
- [ ] **Step 2:** One real cloud read on A4 and on B2 (five bills), and one cloud related search on E2: record the number of calls (≤ 4 each), the ledger rows, `Article text sent` total (+1 per approval), the footer, and the time.
- [ ] **Step 3:** Run the 25-read set through the cloud reader (a copy of `batch-all.js` that forces `unavailable` and clicks through consent, paced to stay under 10 calls a minute). Expected: every story shows the same cards as `out-2026-11-29i.json` or fewer; no card the baseline does not have. A wrong card stops the work: report it; do not tune prompts to pass.
- [ ] **Step 4:** With the override removed, run the normal 25-read set. Expected: identical to `out-2026-11-29i.json`, and `Article text sent` unchanged.
- [ ] **Step 5:** Update the README's "Two doors" paragraph and AI Logic table (new row: `consented.ts`, `cloudAsk`, ONLY_IN_CLOUD, article text with per-step consent); add a learning-log entry (leave "In my words" blank).
- [ ] **Step 6: Commit** `docs: README and learning log for consented cloud reading`
