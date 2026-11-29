# Hybrid summary (device first, cloud with consent) — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Sidebar uses Firebase AI Logic hybrid inference: plain-language summaries of public official bill summaries run on the device when they can, and in the cloud — after the reader's consent — when the summary is too long for Gemini Nano or the browser has no Nano. Private input never takes the cloud path.

**Architecture:** `packages/ai/src/public.ts` gains `summarizeOfficialHybrid`, which picks `PREFER_ON_DEVICE` (fits under the cutoff) or `ONLY_IN_CLOUD` (too long) and reports where it ran from `inferenceSource`. A consent setting (`ask` / `always` / `never`) gates it. The extension gets an App Check `CustomProvider` backed by a callable `issueAppCheckToken`, because App Check is enforced for AI Logic; the website already uses reCAPTCHA Enterprise.

**Tech Stack:** `firebase` 13.4.0 (`@firebase/ai` 3.1.0, `firebase/app-check`), `firebase-admin` (`getAppCheck().createToken`), Cloud Functions v2, React 19, HeroUI v3, Vitest 5.

**Spec:** `docs/superpowers/specs/2026-11-28-sidebar-must-have-design.md` §7.3 summary ladder step 2 ("Too long, default mode → consent card, cloud summary of the public official summary only, badge Cloud") and the App Check paragraph; `docs/superpowers/plans/2026-11-28-sidebar-must-have.md` Phase 2.2; `CLAUDE.md` rules 1–3, 5; `docs/PRD.md` row "Summarize the official bill summary in plain language | Device first | PREFER_ON_DEVICE | Official summary (public)".

## Global Constraints

- Only the public official summary (or the Wisconsin LRB analysis) may be sent to the cloud. `private.ts` keeps `ONLY_ON_DEVICE` and imports nothing cloud-capable.
- No cloud call before consent: the setting is `always`, or the reader pressed the consent card's button for this bill.
- Badge and ledger come from `result.response.inferenceSource`, never from the route we expected.
- SDK fact (read in `@firebase/ai` 3.1.0 `callCloudOrDevice`): `PREFER_ON_DEVICE` uses the device whenever it is available and the cloud otherwise; it does not retry in the cloud when a device call fails, despite the docs. So text over the cutoff uses `ONLY_IN_CLOUD`.
- Cloud model name from Remote Config `cloud_model_name` (default `gemini-3.5-flash-lite`). Cloud input capped at 200,000 characters.
- Ledger row for a cloud summary: `where: "cloud"`, `door: "public"`, `sent: "Public official summary of {number} ({n} characters)"`.
- Consent copy: title "Summarize in the cloud?", body "This bill's official summary is {too long for your device | not something this browser can summarize on the device}. Sidebar can send the public official summary of {number} — not the article you are reading — to Google's Gemini model in the cloud.", button "Summarize in the cloud", checkbox "Remember my choice", link "Keep everything on this device".
- `issueAppCheckToken`: signed-in callers only; per-account 20 per day, per-instance 500 per day; token TTL 1 hour; app ID from config, never from the caller.

## Review Focus

- Consent declined, or setting `never` → no cloud request and no cloud ledger row (Task 2).
- The SDK reports `in_cloud` where we expected the device → badge Cloud, ledger `cloud` (Task 1).
- Token minting fails or the daily limit is reached → the card says the cloud summary is unavailable right now; nothing else breaks (Tasks 3, 4).
- A Wisconsin bill with only an LRB analysis → the same ladder applies (Task 2).
- The website on a browser without Nano (Safari) → consent card, then a Cloud-badged summary (Task 4 browser check).

---

### Task 1: `summarizeOfficialHybrid` in the public door

**Files:** Modify `packages/ai/src/public.ts`, `packages/ai/src/index.ts`; Test `packages/ai/test/doors.test.ts`.

**Interfaces:**
- Produces: `summarizeOfficialHybrid(input: { text: string; length: "card" | "page"; label: string }): Promise<{ text: string; where: "on-device" | "cloud" }>`.
- Produces: `cloudReason(input: { textLength: number; modelStatus: ModelStatus }): "too-long" | "no-model" | null` (null = the on-device path can do it; no consent needed).

- [ ] **Step 1: Failing tests:** under the cutoff → model created with `mode: PREFER_ON_DEVICE` and `inCloudParams.model` from config; over the cutoff → `ONLY_IN_CLOUD`; response `inferenceSource: "in_cloud"` → `where: "cloud"` and ledger row `{ where: "cloud", door: "public", sent: "Public official summary of H.R. 1 (168690 characters)" }`; `"on_device"` → `where: "on-device"`, `sent: "Nothing"`; text over 200,000 characters is cut to 200,000; `cloudReason({ textLength: 30000, modelStatus: "available" })` → `"too-long"`, `({ 500, "unavailable" })` → `"no-model"`, `({ 500, "available" })` → `null`.
- [ ] **Step 2:** `pnpm vitest run packages/ai` — FAIL.
- [ ] **Step 3:** Implement; reuse the existing prompt config (`promptSummaryCard` / `promptSummaryPage`). Ledger written from `inferenceSource` (extend `runOnDevice`'s sibling in `run.ts` or a small `runHybrid` there).
- [ ] **Step 4:** `pnpm test && pnpm typecheck` — PASS.
- [ ] **Step 5: Commit** `feat: hybrid summary of public official text (device first, cloud after consent)`.

### Task 2: Consent setting and the consent card in the summary ladder

**Files:** Create `packages/ui/src/consent.ts` (`ConsentStore` with `chromeStorage` and `localStorage` implementations), `packages/ui/src/bill/CloudConsent.tsx`; Modify `packages/ui/src/bill/SummaryBlock.tsx`, `apps/extension/src/panel/BillCard.tsx`; Tests `packages/ui/test/consent.test.ts`, `packages/ui/test/summaryLadder.test.ts`.

**Interfaces:**
- Consumes: `summarizeOfficialHybrid`, `cloudReason` (Task 1).
- Produces: `type CloudConsent = "ask" | "always" | "never"`; `ConsentStore { get(): Promise<CloudConsent>; set(c: CloudConsent): Promise<void> }`.
- Produces: `decideSummary(input: { reason: "too-long" | "no-model" | null; consent: CloudConsent }): "device" | "cloud" | "ask" | "none"` — `null` → `device`; reason + `always` → `cloud`; reason + `ask` → `ask`; reason + `never` → `none`.

- [ ] **Step 1: Failing tests:** `decideSummary` truth table (all 12 combinations); `ConsentStore` defaults to `ask`; card shows the consent copy from Global Constraints with the right reason wording; pressing "Summarize in the cloud" with "Remember my choice" sets `always`; "Keep everything on this device" sets `never` and sends nothing (mock `summarizeOfficialHybrid` not called).
- [ ] **Step 2:** run — FAIL.
- [ ] **Step 3:** Implement. The bill page's `SummaryBlock` and the panel's card summary both go through `decideSummary`. Badge from the returned `where`.
- [ ] **Step 4:** `pnpm test && pnpm typecheck && pnpm -F extension build && pnpm -F web build` — PASS.
- [ ] **Step 5: Commit** `feat: consent card for cloud summaries; on-device-only setting`.

### Task 3: App Check for the extension (`issueAppCheckToken` + `CustomProvider`)

**Files:** Create `functions/src/issueAppCheckToken.ts`; Modify `functions/src/index.ts`, `apps/extension/src/firebase.ts`; Tests `functions/test/issueAppCheckToken.test.ts`.

**Interfaces:**
- Produces: callable `issueAppCheckToken() => { token: string; expireTimeMillis: number }` (handler takes deps `{ createToken(appId, ttlMillis), allow(uid), now() }`).
- Consumes (extension): `initializeAppCheck(app, { provider: new CustomProvider({ getToken }), isTokenAutoRefreshEnabled: true })`, `getToken` calls the callable after `ensureSignedIn()`.

- [ ] **Step 1: Failing tests:** unauthenticated → `unauthenticated`; 21st call in a day for one account → `resource-exhausted`; token for the extension's app ID with `ttlMillis: 3_600_000`; `expireTimeMillis = now + 3_600_000`.
- [ ] **Step 2:** run — FAIL.
- [ ] **Step 3:** Implement; deploy `issueAppCheckToken` (production deploy; new public endpoint; signed-in only).
- [ ] **Step 4:** Live check with a throwaway anonymous user: token returned; a second account's 21st call refused (unit-tested; live check of one call only).
- [ ] **Step 5: Commit** `feat: App Check for the extension via a custom provider`.

### Task 4: Browser checks and docs

- [ ] **Step 1:** Extension in Tarik's Chrome: H.R. 1 (A5) card → consent card ("too long for your device") → Cloud badge and a summary; ledger shows the cloud row with the character count and "Article text sent: none".
- [ ] **Step 2:** Website `https://sidebar-law.web.app/bill/us-119-hr-1` in a browser without Nano (or Chrome with the model unavailable) → consent card ("not something this browser can summarize") → Cloud badge.
- [ ] **Step 3:** A short summary with Nano ready → On-device badge, no consent card, no cloud row.
- [ ] **Step 4:** README: "Where Firebase AI Logic runs" row for `summarizeOfficialHybrid` (`PREFER_ON_DEVICE` / `ONLY_IN_CLOUD`, public official summary only, after consent) and a short "Hybrid inference" section: routing by privacy class (private → device only; public → device first, cloud with consent). Decision 011 (house format): why consent-gated hybrid on public text only; the SDK finding; cost cap. Learning-log entry: the docs say PREFER_ON_DEVICE retries in the cloud; the 3.1.0 code does not.
- [ ] **Step 5: Commit** `docs: hybrid inference (decision 011)`.
