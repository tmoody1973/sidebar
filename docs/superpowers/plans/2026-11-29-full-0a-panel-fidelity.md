# Full Product 0A: Bill Card and Panel States Match Their Designs — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** The extension panel's bill card and its loading, lookup-failed, offline and no-bills states match `mockups/Main.dc.html` and `mockups/States.dc.html` in layout, copy and type.

**Architecture:** Pure helpers in `@sidebar/core` produce every derived string (stage bar label, footer sentence, official-site URL) so the React components only lay out. `BillCard` is rebuilt to the mockup's structure; one `StateCard` component renders every message state. Fonts are bundled with the build; no request goes to a font server.

**Tech Stack:** React 19, HeroUI v3 (`@heroui/react` 3.2.8), Tailwind CSS v4, Vite, Vitest + Testing Library (jsdom). Fetch current HeroUI v3 and Fontsource docs with Context7 before writing against them (docs-first rule).

**Spec:** `mockups/Main.dc.html`, `mockups/States.dc.html` (the source of truth: read both in full before any task), `mockups/README.md` (colour roles), `.superpowers/sdd/2026-11-29-full-product/GAP-LIST.md` and `audit-A-extension.md`, `CLAUDE.md`.

## Global Constraints

- CLAUDE.md hard rules 1–7 and UX rules. No model call is added or changed in this plan; the read pipeline (`pipeline.ts`, `packages/ai`) is not touched.
- Every outbound request is in the privacy ledger (rule 5): fonts are bundled files, never fetched from `fonts.googleapis.com` or any other host.
- Colours, sizes and copy come from the mockup files, verbatim. Roles: ink `#101828`, secondary text `#475467`, body text `#344054`, border `#E4E7EC`, panel background `#F6F7F9`, primary `#1F4FD8`, on-device green `#0B6B50` on `#E3F4EE`. Controls at least 44 px tall.
- HeroUI components as they come (Button, Card, ProgressBar, Skeleton, Link); no clickable `div`s.
- One source badge per card. One primary action per card and per state.
- Out of scope here, tracked in GAP-LIST.md: "News report" label (phase 6), "What this means for you" (phase 2), cloud buttons and the downloading / not-supported states (plan 0B), "Watch this topic" (phase 3), in-article highlights (plan 0E), reading automatically when the panel opens (phase 2, with the "When to run" setting). The "Read this article" button and the header's "Open my docket" / "Open on the web" links stay as they are.
- Kept although not in the mockup, because Tarik asked for them on 2026-11-28: last-action text, "Referred to", "Found in this story" quote, "Copy context", the date-match note. They sit below the mockup's grid, in that order.
- Gate: the 25-read accuracy set shows the same cards as `.superpowers/sdd/2026-11-28-on-device-voting-showcase/out-2026-11-29g.json`.

## Review Focus

1. **A bill with no cosponsor count** (`cosponsorCount === null`): the cell reads "Not listed", the grid keeps four cells.
2. **A Senate-origin or Wisconsin bill**: the stage bar's label names the right chambers ("passed the Senate", "passed the Assembly"), never "House" by default.
3. **A read with several lookups, retries included**: the footer counts distinct bill numbers, not requests.
4. **A lookup-failed card for a Wisconsin bill**: the body names Open States and the secondary button opens the Wisconsin Legislature page, not Congress.gov.
5. **Narrow panel (360 px)**: the 2x2 grid, badge row and action row wrap without overflow or overlap.

---

### Task 1: Fonts bundled with the build

**Files:**
- Modify: `packages/ui/package.json` (add `@fontsource/inter`, `@fontsource/space-grotesk`), `packages/ui/src/styles.css`
- Test: `packages/ui/test/fonts.test.ts`

**Interfaces:**
- Produces: CSS custom properties `--font-sans` (Inter, system-ui, sans-serif) as the body font and `--font-display` ('Space Grotesk', sans-serif); Tailwind utility `font-display` for the wordmark and bill numbers.

- [ ] **Step 1: Write the failing test** `styles.css bundles Inter 400/500/600 and Space Grotesk 500/600 and names no remote font host`: read `packages/ui/src/styles.css`; expect it to import `@fontsource/inter/400.css`, `/500.css`, `/600.css`, `@fontsource/space-grotesk/500.css`, `/600.css`; expect it not to contain `fonts.googleapis.com` or `fonts.gstatic.com`; expect `--font-display` to be defined.
- [ ] **Step 2: Run** `npx vitest run packages/ui/test/fonts.test.ts` — Expected: FAIL (imports absent).
- [ ] **Step 3: Implement.** Add the two packages with pnpm; import the five weight files at the top of `styles.css`; set the body font and the `font-display` theme token (Tailwind v4 `@theme`).
- [ ] **Step 4: Run** the test, then `pnpm -r build` and `grep -rl "googleapis\|gstatic" apps/extension/dist apps/web/dist` — Expected: test PASS; build succeeds; grep prints nothing; `apps/extension/dist/assets` contains `.woff2` files.
- [ ] **Step 5: Commit** `feat(ui): bundle Inter and Space Grotesk; no font requests`

### Task 2: Stage bar helper

**Files:**
- Create: `packages/core/src/stageBar.ts`; modify `packages/core/src/index.ts` (export), `packages/ui/src/bill/Timeline.tsx` (use the shared stage names)
- Test: `packages/core/test/stageBar.test.ts`

**Interfaces:**
- Produces: `stageNames(record: BillRecord): [string, string, string, string, string]` (moved from Timeline's `stages`: "Introduced", "Committee", `${first} vote`, second chamber, signer) and `stageBar(record: BillRecord, stage: StageResult): { filled: 1 | 2 | 3 | 4 | 5; total: 5; label: string }` where `filled = stage.reached + 1`.

- [ ] **Step 1: Write the failing tests** with these exact labels: US House bill, reached 0 → `{ filled: 1, total: 5, label: "Stage 1 of 5: introduced" }`; reached 1 → `"Stage 2 of 5: in committee"`; reached 2, House origin → `"Stage 3 of 5: passed the House"`; reached 2, Senate origin → `"Stage 3 of 5: passed the Senate"`; reached 3, House origin → `"Stage 4 of 5: passed the Senate"`; reached 4 with outcome `"law"` → `"Stage 5 of 5: became law"`; outcome `"vetoed"` at reached 4 → `"Stage 5 of 5: vetoed"`; Wisconsin Assembly bill, reached 2 → `"Stage 3 of 5: passed the Assembly"`. Use fixtures from `packages/core/test/load` as `stage.test.ts` does.
- [ ] **Step 2: Run** `npx vitest run packages/core/test/stageBar.test.ts` — Expected: FAIL (module missing).
- [ ] **Step 3: Implement** both functions; Timeline imports `stageNames` and keeps its explainer sentences.
- [ ] **Step 4: Run** `npm test` — Expected: all pass, Timeline tests unchanged.
- [ ] **Step 5: Commit** `feat(core): stage bar label and shared stage names`

### Task 3: Footer sentence helper

**Files:**
- Create: `packages/core/src/sentSummary.ts`; modify `packages/core/src/index.ts`
- Test: `packages/core/test/sentSummary.test.ts`

**Interfaces:**
- Consumes: ledger rows (`{ task: string; where: string; sent: string }`) written since the read began.
- Produces: `sentSummary(rows: readonly { task: string; where: string; sent: string }[], keywords: readonly string[]): string`. Bill numbers are the distinct captures of `/^Bill number: ([^,.]+)/` over rows whose `task` is `"Fetch official record"`. Rows with `where === "account"` or `"on-device"` are ignored: nothing in them comes from the page.

- [ ] **Step 1: Write the failing tests** with exact strings:
  - no lookup rows, no keywords → `"Nothing has been sent."`
  - one bill number (two rows for the same number count once) → `"Sent from this page: the bill number only. Article text sent: none."`
  - three distinct numbers → `"Sent from this page: 3 bill numbers only. Article text sent: none."`
  - keywords `["rent increase notice", "local rent rules"]`, no lookups → `"Sent from this page: topic keywords only (rent increase notice, local rent rules). Article text sent: none."`
  - one number and keywords → `"Sent from this page: the bill number and topic keywords (rent increase notice, local rent rules). Article text sent: none."`
  - account and on-device rows alone → `"Nothing has been sent."`
- [ ] **Step 2: Run** `npx vitest run packages/core/test/sentSummary.test.ts` — Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** the test — Expected: PASS.
- [ ] **Step 5: Commit** `feat(core): footer sentence from the ledger`

### Task 4: Official-site URL for a bill that could not be looked up

**Files:**
- Create: `packages/core/src/officialSite.ts`; modify `packages/core/src/index.ts`
- Test: `packages/core/test/officialSite.test.ts`

**Interfaces:**
- Produces: `officialSite(billId: string): { source: "Congress.gov" | "Open States"; siteName: "Congress.gov" | "the Wisconsin Legislature site"; url: string } | null` (null for an invalid ID; uses `parseBillId`, `ordinal`).

- [ ] **Step 1: Write the failing tests:** `us-119-hr-5408` → url `https://www.congress.gov/bill/119th-congress/house-bill/5408`, source and siteName `"Congress.gov"`; `us-119-s-1837` → `.../119th-congress/senate-bill/1837`; `us-118-hjres-7` → `.../118th-congress/house-joint-resolution/7`; `us-119-sconres-3` → `.../senate-concurrent-resolution/3`; `us-119-hres-12` → `.../house-resolution/12`; `wi-2025-ab-180` → url `https://docs.legis.wisconsin.gov/2025/proposals/ab180`, source `"Open States"`, siteName `"the Wisconsin Legislature site"`; `wi-2025-sjr-4` → `.../2025/proposals/sjr4`; `"nonsense"` → `null`.
- [ ] **Step 2: Run** the test — Expected: FAIL.
- [ ] **Step 3: Implement** with a type-to-slug map for the eight federal types.
- [ ] **Step 4: Run** the test — Expected: PASS.
- [ ] **Step 5: Commit** `feat(core): official-site URL from a bill ID`

### Task 5: Bill card to the mockup

**Files:**
- Modify: `apps/extension/src/panel/BillCard.tsx`
- Test: `apps/extension/test/BillCard.test.tsx`

**Interfaces:**
- Consumes: `stageBar` (Task 2).

Card structure, top to bottom, from `Main.dc.html` (white card, 1 px `#E4E7EC` border, 12 px radius, 16 px padding, 12 px gaps):
1. Row: bill number (`font-display`, 20 px, 600) left; `whereLabel(record)` right (12 px, `#475467`).
2. Title (15 px, 600, line-height 1.35).
3. Stage bar: five 6 px segments, 4 px gap, filled `#1F4FD8`, empty `#D0D5DD`; `role="img"` with `aria-label` = `stageBar(...).label`.
4. Grid, two columns, 10 px gap, labels 12 px `#475467`, values 13 px 500: **Stage** (`stageLabel`, plus " · Session ended" as today), **Last action** (long date or "Not listed"), **Sponsor** (the sponsor's name only, or "Not listed"), **Cosponsors** (`record.cosponsorCount` or "Not listed").
5. Kept extras, full width: last-action text; "Referred to" (when a committee is found); "Found in this story" quote (when present).
6. Summary paragraph (14 px, line-height 1.5, `#344054`), when there is one; the date-match note below it when `assumed`.
7. Row: one source badge left (On-device or Cloud when a summary is shown; Lookup when there is no summary); right, the links "Copy context" and "Official record" (12 px).
8. Row: "Save to docket" (primary, fills the row, 44 px) and "Details" (link, 44 px). Copy and save status messages below, as today.

- [ ] **Step 1: Write the failing tests** (keep the existing ones passing): the stage bar is `getByRole("img", { name: "Stage 5 of 5: became law" })` for the H.R. 1 fixture; "Cosponsors" shows the fixture's count; with `cosponsorCount: null` the cell shows "Not listed"; the sponsor cell shows the name and not the party word; exactly one of the texts On-device / Cloud / Lookup is present (with a summary: On-device and no Lookup; with `summaryText: null`: Lookup); "Save to docket" and "Details" share one parent row; "Copy context" and "Official record" are both present.
- [ ] **Step 2: Run** `npx vitest run apps/extension/test/BillCard.test.tsx` — Expected: the new tests FAIL.
- [ ] **Step 3: Implement** the structure above with HeroUI `Card`, `Button` and `Link`.
- [ ] **Step 4: Run** `npm test && npm run typecheck` — Expected: all pass, no type errors.
- [ ] **Step 5: Commit** `feat(panel): bill card matches the Main mockup`

### Task 6: State cards to the mockup

**Files:**
- Create: `apps/extension/src/panel/StateCard.tsx`
- Modify: `apps/extension/src/panel/App.tsx`, `apps/extension/src/panel/BillCard.tsx` (`LookupErrorCard`), `apps/extension/src/panel/related.ts` (carry `keywords` and `jurisdiction` in every `RelatedResult` variant that searched or tried to), `apps/extension/src/panel/RelatedBills.tsx` only if its props change
- Test: `apps/extension/test/StateCard.test.tsx`, `apps/extension/test/related.test.ts`, `apps/extension/test/App.states.test.tsx` (new)

**Interfaces:**
- Consumes: `sentSummary` (Task 3), `officialSite` (Task 4).
- Produces: `StateCard({ title, body, progress?, primary?, secondary?, foot? })` where `primary` and `secondary` are `{ label: string; onPress?: () => void; href?: string }`; `RelatedResult` variants gain `keywords: string[]` and `jurisdiction: "us" | "wi" | null`.

`StateCard` from `States.dc.html`: white card, 12 px radius, 18 px padding, 10 px gaps; title 16 px 600; body 14 px `#344054`; optional progress bar 8 px; primary button (blue, 44 px, full width); optional secondary (white, 1 px `#D0D5DD` border, 44 px); `foot` is rendered by the caller at the bottom of the panel (12 px, `#475467`).

States in scope and their exact copy:
- **Loading:** line "Reading this article on your device…" and a skeleton card with seven bars: 40% × 20 px, 75% × 14 px, full × 6 px, 100% × 12 px, 90% × 12 px, 60% × 12 px, full × 44 px.
- **Record lookup failed** (`LookupErrorCard`, props `billId`, `label`, `onRetry`): title "Could not reach the official record"; body `Sidebar found ${label} in this story, but ${source} did not respond. Your article was not sent anywhere.`; primary "Retry"; secondary `Open ${siteName}` linking to `officialSite(billId).url` in a new tab (no secondary when `officialSite` returns null).
- **Offline:** title "You are offline"; body `Sidebar can still read this article on your device. It found ${n} bill${n === 1 ? "" : "s"}. Status lookups will run when you reconnect.`; primary "Show what was found", which reveals the list of found bill numbers below the card; foot "Nothing has been sent."
- **No bills found** (related search ran, nothing matched or nothing found): title "No pending legislation found for this story"; body `Sidebar found the topic "${keywords[0]}" but no bill in ${jurisdiction === "wi" ? "Wisconsin" : "Congress"} matches it yet.`; when the search could not run (`not-searched`), keep today's body; no button in this plan.
- **Panel footer everywhere a read has finished:** `sentSummary(rows, keywords)` followed by the "View privacy ledger" link.

- [ ] **Step 1: Write the failing tests.** `StateCard` renders title, body, a primary button and, when given, a secondary and a progress bar. `LookupErrorCard` for `us-119-hr-5408` / "H.R. 5408" shows the body naming Congress.gov and a link "Open Congress.gov" with href `https://www.congress.gov/bill/119th-congress/house-bill/5408`; for `wi-2025-ab-180` it names Open States and links "Open the Wisconsin Legislature site". `findRelated` results carry `keywords` and `jurisdiction` in the `related`, `nothing-found`, `none-matched` and `not-searched` cases (extend the existing related tests). App states (render `App`'s result view with fakes): offline with two found numbers shows "It found 2 bills." and, after pressing "Show what was found", both numbers; the loading view has seven skeleton bars.
- [ ] **Step 2: Run** `npx vitest run apps/extension/test` — Expected: the new tests FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** `npm test && npm run typecheck && (cd apps/extension && npm run build)` — Expected: all pass; build succeeds.
- [ ] **Step 5: Commit** `feat(panel): loading, lookup-failed, offline and no-bills states match the States mockup`

### Task 7: Check against the designs in Chrome

**Files:**
- Modify: `.superpowers/sdd/HANDOFF-2026-11-28.md`, `.superpowers/sdd/2026-11-29-full-product/GAP-LIST.md`

- [ ] **Step 1:** Reload the extension, open the panel in its own window, read the A4 story, and take a screenshot of the panel at 400 px wide. Compare it with `mockups/Main.dc.html` region by region (header, count row, card rows 1–8, footer). Expected: same order, sizes and colours; the only differences are the items listed as out of scope or kept extras.
- [ ] **Step 2:** Force and screenshot each state: loading (during a read), offline (DevTools network offline, then read), lookup failed (offline after the candidate check is not possible; use the unit tests as evidence and say so). Expected: copy matches the plan's strings exactly.
- [ ] **Step 3:** Resize the panel to 360 px and screenshot the card. Expected: no overflow or overlap.
- [ ] **Step 4:** Run `.superpowers/sdd/2026-11-28-on-device-voting-showcase/batch-all.js` (25 reads) and compare cards with `out-2026-11-29g.json`. Expected: 21 of 21 stories identical.
- [ ] **Step 5:** Record results and anything that still differs from the mockups in the handoff and gap list; commit `docs: plan 0A results`.
