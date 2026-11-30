# Full Product 0C: Website Shell, Docket and Privacy Ledger Match Their Designs — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** The website (and, per decision D5, the same screens inside the extension) gets the designs' left-navigation shell, and the Docket and Privacy ledger pages match `mockups/Docket.dc.html` and `mockups/Ledger.dc.html` in layout, copy and states, with every control working on real data.

**Architecture:** The screens stay "written once, packaged twice" (decision 003): React components in `packages/ui`, wired by `apps/web` (one SPA, `matchRoute(pathname)`, plain links and full page loads, Firebase Hosting's existing `** → /index.html` rewrite) and by the extension's HTML pages (`docket.html`, `ledger.html`, …). Every derived string (changed-strip line, short dates, CSV, ledger time, week totals) is a pure function with a unit test. The website reaches Firebase only through one `Services` object, so Playwright end-to-end tests swap in fake services that hold the designs' sample data.

**Tech Stack:** React 19.3.1, `@heroui/react` 3.2.8 (Table, ToggleButtonGroup `isDetached`, SearchField, Select + ListBox, Modal, AlertDialog, TextField + Label + Input + Description + FieldError, Button, Link, Card, Skeleton, Alert), Tailwind CSS 4.3.5, Vite 8.4.0, Firebase JS SDK 13.4.0 (no new calls), Vitest 5.1.2 + Testing Library (jsdom), new dev dependency `@playwright/test` (pin the exact version installed). No router library (see "Router" below).

**Spec:** `mockups/Docket.dc.html`, `mockups/Ledger.dc.html` (read both in full, including the `<script>` sample data), `mockups/README.md`, `mockups/canvas.json`; shared shell confirmed in `BillPage.dc.html`, `Settings.dc.html`, `Watches.dc.html`, `Clients.dc.html`; `CLAUDE.md`; `docs/PRD.md` §Web app 1, 4, 5, §UX standards; `.superpowers/sdd/2026-11-29-full-product/{audit-B-web-built,audit-C-unbuilt-web,GAP-LIST}.md`; decisions 003, 019, 021.

**Docs checked (Context7, 2026-11-30):** `/llmstxt/heroui_react_llms_txt` (no 3.2.8 index; current docs served; every component name above was then confirmed in the installed `node_modules/@heroui/react@3.2.8/dist`, including `RouterProvider`, `ToggleButtonGroup` `isDetached`, `Table.Row` props from React Aria `Row`); `/websites/react-aria_adobe` (table rows with `href` trigger native navigation; client routers must use `onAction`); `/firebase/firebase-js-sdk` (13.4.0 not indexed; current: `deleteDoc`/`setDoc` promises do not settle while offline); `/websites/developer_chrome_extensions` (`externally_connectable.matches`, `runtime.onMessageExternal`); `/websites/playwright_dev` (`webServer`, `use.baseURL`, `use.viewport`); `/websites/tailwindcss` (v4 `max-sm` = `width < 40rem`, arbitrary `basis-[…]`, `sr-only`). Docs and PRD disagree once: the PRD's component table says "Table with sorting"; the design has no sort control, so none is built.

---

## Decisions needed from the owner

Each has a recommendation first. The tasks below are written for the recommendations; where a different choice changes a task, the task says so.

**D1. How the website's ledger page (and the Docket's status note) read "the device's" ledger.** The ledger lives in each origin's own storage: the extension writes `chrome.storage.local` (`apps/extension/src/firebase.ts:50`), the website writes its own `localStorage` (`apps/web/src/firebase.ts:33`). A page on `sidebar-law.web.app` cannot read extension storage. The manifest has no `externally_connectable`. Audit B and GAP-LIST say the same.
- **(a) Recommended: each copy shows its own store, and says so.** Decision 003 already makes the extension copy "the main one": the extension's `ledger.html` and `docket.html` show the designs with the extension's real ledger. The website shows the website's own rows and one line of scope. Cost: two ledgers; the website copy carries two sentences that are not in the design (both marked NEW WORDING below); the website cannot show what the extension sent.
- **(b) Read-only bridge with `externally_connectable`.** Manifest gains `"externally_connectable": { "matches": ["https://sidebar-law.web.app/*"] }`; the service worker answers one read-only message with ledger rows; the website calls `chrome.runtime.sendMessage(EXTENSION_ID, …)`. Cost: the website must know the extension ID, so the manifest needs a pinned `key` (public, but the matching private key must never enter the repo); a manifest change goes back through Chrome Web Store review; any script that ever runs on the site (one XSS bug) can read the full device ledger; more service-worker code and tests; a fallback is still needed when the extension is absent.
- **(c) Website hands off to the extension's ledger page.** Cost: also needs the extension ID, plus `web_accessible_resources` for `ledger.html`, which lets every website detect the extension. Worst of both.

**D2. What "Topic watches" and "Settings" do in the navigation before their plans land.**
- **(a) Recommended: real routes with an honest "not built yet" page** (`/watches`, `/settings`, and `watches.html`, `settings.html` in the extension): the design's heading, one card that says plainly the page is not built and where the nearest working feature is, and a link back to the docket. Cost: two placeholder pages a judge can open.
- **(b) Disabled nav items labelled "Coming later".** Cost: the nav no longer matches the design; disabled links confuse keyboard users.
- **(c) Hide the two items until built.** Cost: nav does not match the design; the brief forbids hiding them silently.

**D3. Where docket topics come from.** Nothing in the data model supplies a topic today: `DocketEntry` has four fields (rules enforce exactly four), `BillRecord` has no topic. Congress.gov's bill record carries an official `policyArea.name` (fixture: "Economics and Public Finance"); Open States gives Wisconsin bills a long unranked `subject` list, not one topic.
- **(a) Recommended: group by the official Congress.gov policy area, read at display time; store nothing new.** Add optional `policyArea` to `BillRecord`, parsed by `fromCongressGov`; Wisconsin bills and any bill without one go under "No official topic". Cost: headings are Congress.gov's category names ("Health", "Housing and Community Development"), not the design's friendlier sample names; every Wisconsin bill sits in one group; `lookupBill` must be redeployed (ask first) and cached records refresh within 6 hours.
- **(b) No grouping in this plan;** one list until topic watches (phase 3). Cost: a visible mismatch with the design.
- **(c) A topic stored per saved bill (PRD data model lists `topic`).** Cost: changes the four-field rules and the README privacy promise; a topic chosen from the article would be derived from private text (rule 2).

**D4. Reading trail.** Nothing records a reading trail today (no code writes article titles anywhere; GAP-LIST puts it in phase 2 with the "Reading trail: This device only / Sync to account" setting the design's copy refers to).
- **(a) Recommended: out of this plan.** The Ledger page shows the section's heading, the "Stored on this device only" chip and an honest empty state. Cost: the design's trail rows are not shown until phase 2.
- **(b) Smallest real trail now:** the panel writes `{ title, site, billIds, at }` to `chrome.storage.local` after a read that found bills; the extension's ledger page lists them with delete and clear; the website shows the explainer. Cost: touches the panel's read flow (`apps/extension/src/panel/App.tsx`, outside both parallel tasks), adds a new private store, and its "Not synced unless you turn that on in Settings" sentence still has no Settings to point to.

**D5. Does the extension's copy of these screens get the shell too?**
- **(a) Recommended: yes.** One `AppShell` in `packages/ui`; the extension pages pass `docket.html`-style links. Decision 003 calls the extension copy the main one, so leaving it without the designed shell would make the main copy the less faithful one. Cost: two small new extension pages (`watches.html`, `settings.html`) and four entry files touched.
- **(b) Website only.** Cost: the extension's docket and ledger pages keep today's plain layout.

**D6. Removing a bill.** PRD §Docket asks for "Remove a bill"; no design shows a remove control (not Docket, not BillPage).
- **(a) Recommended: a sixth, narrow cell per docket row with a tertiary "Remove" button and a confirmation dialog.** Cost: a visible addition to the design's five-column row.
- **(b) Remove only from the bill page, in plan 0D.** Cost: no remove on the docket; the design for 0D has no control either.

---

## Design inventory

Values from the files' inline styles. "Sample" means the value comes from `renderVals()` and must come from real data.

### Shared shell (identical in Docket, Ledger, BillPage, Settings, Watches)

- Page: `display:flex; flex-wrap:wrap`, background `#F6F7F9`, body Inter, ink `#101828`; links `#1F4FD8`, hover `#163BA6`.
- Nav (`<nav aria-label="Main">`): `flex: 1 1 220px`, white, `border-right: 1px solid #E4E7EC`, padding 24px 16px, column, gap 6px.
- Wordmark "Sidebar": Space Grotesk 20px 600, padding 0 12px 16px.
- Items, in order: **Docket**, **Topic watches**, **Privacy ledger**, **Settings**. Each: min-height 44px, padding 0 12px, radius 8px, 14px, no underline. Inactive: `#344054`, 500. Current (`aria-current="page"`): background `#E3ECFF`, `#163BA6`, 600.
- BillPage marks **Docket** current. Clients.dc.html inserts **Clients** after Docket (a later plan): the item list is data so that is one entry.
- Status note (Docket only): margin-top 24px, padding 12px, radius 10px, `#E3F4EE` background, 12px / line-height 1.5, `#0B6B50`: "On-device model ready. Article text sent this week: none." Clients.dc.html shows the grey variant of this box (`#F0F2F5`, `#344054`), used here for every non-ready model status.
- Main: `flex: 999 1 560px`, min-width 0, padding 32px 40px, column, gap 20px.
- Below 780 px (220 + 560) the flex rules wrap the nav above the content at full width: keep exactly that (PRD: "the sidebar stacks, tables scroll inside their box"). NEW: below Tailwind `max-sm` (40rem) main padding becomes 24px 16px.
- Not in any design, kept on the website because decision 021 needs it: an account line at the bottom of the nav ("Signed in as {email}" 12px `#475467`, or a secondary "Sign in with Google" button, 44px) and the sign-in message (`role="status"`) at the top of main. The current header's paragraph "In Google Chrome with the Sidebar extension, these pages also open inside the extension…" is removed; its ledger point moves into D1's scope line.

### Docket (`Docket.dc.html`, 1360 × 900)

- Header row: flex-wrap, gap 12px, space-between, centred.
  - H1 "Your docket": Space Grotesk 30px 600.
  - Subtitle 14px `#475467`, margin-top 4px. Design: "7 bills saved from 12 articles. Sample data." Real: `${n} bill(s) saved.` (the article count needs the reading trail, D4; NEW WORDING).
  - Buttons, gap 8px, 44px tall, padding 0 14px, radius 8px, 14px 600: **Download CSV** (white, 1px `#D0D5DD`, `#101828`) then **Add bill by number** (primary `#1F4FD8`, white; the page's one primary).
- "Changed since you last looked" `<section aria-label=…>`: white, 1px `#C9D8FF`, radius 12px, padding 16px 20px, gap 10px. Title 13px 600 `#163BA6`. Items: flex-wrap gap 12px; each a link, `flex: 1 1 260px`, 1px `#E4E7EC`, radius 10px, padding 12px 14px, gap 4px; line 1 14px 600 "H.R. 1234 · Insulin Price Cap Act"; line 2 13px `#475467` "Moved: Introduced → Reported by committee, Nov 19" / "New: public hearing scheduled" (sample).
- Filter row: flex-wrap, gap 8px. Visually hidden label "Search docket"; search input `flex: 1 1 240px`, 44px, 1px `#D0D5DD`, radius 8px, padding 0 12px, 14px, placeholder "Search by number or title". Buttons 44px, padding 0 14px, radius 8px, 13px: **All** (selected: 1px `#1F4FD8`, `#E3ECFF`, `#163BA6`, 600), **Federal**, **Wisconsin**, **Stage: any** (unselected: 1px `#D0D5DD`, white, `#344054`, 500).
- Groups: section, gap 8px; H2 13px 600, letter-spacing 0.06em, uppercase, `#475467` (sample topics "Health costs", "Housing", "Education"). Card: white, 1px `#E4E7EC`, radius 12px, `overflow-x: auto`. Row = whole-row link: grid `110px minmax(200px,2fr) minmax(120px,1fr) minmax(160px,1.2fr) 110px`, gap 16px, min-width 760px, padding 14px 20px, bottom border `#F0F2F5`. Cells: number Space Grotesk 15px 600; title 14px 500; where 13px `#475467` ("U.S. House", "Wisconsin Senate"); stage 13px `#344054`; date 13px `#475467`, right-aligned ("Nov 19"). No visible column header.
- Sample data (all of it): the seven bills, three topics, two changed items.
- Only the success state is designed.

### Privacy ledger (`Ledger.dc.html`, 1360 × 900)

- Nav has no status note.
- Header: H1 "Privacy ledger" (Space Grotesk 30px 600); subtitle 14px `#475467` "Every AI call and every request, and exactly what was sent." (drop "Sample data."). Buttons (both secondary, 44px, 14px 600, white, 1px `#D0D5DD`): **Export log**, **Clear log**. No primary button on this screen.
- Totals: grid `repeat(auto-fit, minmax(180px, 1fr))`, gap 12px; tiles radius 12px, padding 16px 20px; label 13px; value Space Grotesk 32px 600.
  - "Ran on this device": `#E3F4EE` / `#0B6B50`. "Sent to the cloud": `#FDF0E1` / `#7A3A05`. "Public record lookups": white, 1px `#E4E7EC`, label `#475467`. "Article text sent": `#101828`, label `#D0D5DD`, value white. Sample 41 / 2 / 18 / 0.
- Table card: white, 1px `#E4E7EC`, radius 12px, `overflow-x: auto`. Columns `90px minmax(180px,1.4fr) 120px minmax(240px,2fr)`, gap 16px, min-width 720px, padding 12px 20px. Header 12px 600, letter-spacing 0.05em, uppercase, `#475467`, bottom border `#E4E7EC`: TIME, TASK, RAN WHERE, WHAT LEFT THIS DEVICE. Rows 14px, bottom border `#F0F2F5`: time `#475467` ("9:42 AM"); task 500; badge 12px 600, padding 4px 9px, radius 10px — On-device `#0B6B50`/`#E3F4EE`, Cloud `#7A3A05`/`#FDF0E1`, Lookup `#344054`/`#F0F2F5`; sent `#344054`. Sample rows oldest first.
- Reading trail card: white, 1px `#E4E7EC`, radius 12px, padding 20px 24px, gap 10px. H2 "Reading trail" 17px 600; chip "Stored on this device only" 12px 500 `#0B6B50` on `#E3F4EE`, padding 4px 9px, radius 10px; line 13px `#475467` "Which articles led you to which bills. Not synced unless you turn that on in Settings."; rows (sample) "title · site" + bill links.
- Only the success state is designed.

### Contradictions found (design vs CLAUDE.md, PRD or code)

1. Ledger sample shows a Cloud row "Answer question on full bill text … your question. You approved this." while "Article text sent" is 0. Rule 2 (decision 017) says that row "counts as private text sent", and `totals()` counts it in `articleTextSent`. Real data will show 1. The tile's label says "Article text", the rule says "private text": owner may want the label reworded.
2. Stage words: design "Passed Senate", "Signed into law"; code (`stageLabel`, shared with the panel card) says "Passed the Senate", "Became law". Code wording kept.
3. Dates: design "Nov 19"; PRD UX §5 "Dates are written out ('Nov 19, 2026')". Plan: "Nov 19" in the current year, "Nov 19, 2025" otherwise.
4. Ledger order: design sample is oldest first; the store and today's page are newest first. Kept newest first (a 5,000-row log read from the top). Owner may overrule.
5. Ledger rows with `where: "account"` (sign-in, docket loads) exist in real data; the design has no "Account" badge. Kept, grey, word "Account".
6. PRD asks for a ledger filter (on-device / cloud / lookups), docket sort, and live docket updates within 2 s; the designs show none. Not built here (see "Not in this plan").
7. The reading-trail line promises a Settings switch that does not exist (D4).

---

## Global Constraints

- CLAUDE.md hard rules 1–7 and UX rules apply. No model call is added or changed. The read pipeline, `packages/ai` and `functions/src/searchRelated.ts` are not touched.
- Rule 4: "Add bill by number" saves only after `lookupBill(billId)` (website: `apps/web/src/firebase.ts`; extension: `apps/extension/src/firebase.ts`; both call the `lookupBill` Cloud Function) returns a record. A typed number that does not parse, or does not resolve, is never saved.
- Rule 5: every outbound request keeps its existing ledger row (`lookupBill`, `saveBill`, `removeBill`, `listDocket` already append theirs). CSV and log export are local downloads: no request, no row.
- Rule 7: same layout and fields for every bill; no colour without a word.
- Copy is verbatim from the design file unless marked **NEW WORDING FOR THE OWNER TO REVIEW** (abbreviated NEW below) or **KEPT** (existing text the owner approved earlier). Product voice: plain, careful, sentence case, no exclamation marks.
- Colours (hex, exact): ink `#101828`; secondary `#475467`; body `#344054`; border `#E4E7EC`; row rule `#F0F2F5`; control border `#D0D5DD`; page `#F6F7F9`; primary `#1F4FD8`; current nav `#E3ECFF`/`#163BA6`; strip border `#C9D8FF`; on-device `#0B6B50`/`#E3F4EE`; cloud `#7A3A05`/`#FDF0E1`; lookup `#344054`/`#F0F2F5`.
- HeroUI components as they come, styled with `className` to the measurements above (plan 0A precedent). No clickable `div`s. Every control at least 44 px tall. Text contrast at least 4.5:1.
- Router: none added. `firebase.json` already rewrites `**` to `/index.html`, so any client routing works on Hosting. Plain `<a href>` links with full page loads (as the extension pages already do) need no router code; HeroUI 3.2.8 exports `RouterProvider` if page loads ever feel slow.
- Routes (website): `/` Docket, `/ledger` Privacy ledger, `/watches` Topic watches, `/settings` Settings, `/bill/:id` existing bill page (nav current = Docket), anything else Not found. A trailing slash is accepted. Extension: `docket.html`, `ledger.html`, `watches.html`, `settings.html`, `bill.html?id=`.
- Whole-row and strip links go to the existing bill page (`/bill/{billId}` on the website, `bill.html?id={billId}` in the extension). Opening it calls the existing `markSeen`, which is what "last looked" means.
- **Ask before deploying Hosting, Functions or Firestore rules.** Nothing in this plan deploys. `lookupBill` needs a redeploy for topic headings (D3a); Hosting needs one for the website to change.
- Tasks 3 and 4 add no dependencies and touch disjoint files (table below).

## Review Focus

1. **A saved bill whose official lookup fails** (`record === null`): its row still shows the number (from the bill ID), "Could not reach the official record" as title, is found by number search, is in the CSV, appears only under "Stage: any", and the strip says it could not be checked, with Retry. Test in Task 3.
2. **Typed numbers in odd forms**: "hr1234", "H. R. 1234", "AB50", "  S. 456 ", "Senate Bill 12" (Congress or Wisconsin?), "H.R. 1234 and S. 5", "H.R. 0", "insulin", a number already saved. Valid forms normalise; the rest get a field message and never reach `lookupBill`; an already-saved number never reaches `saveBill` (the rules would refuse the overwrite and show a confusing error). Test in Task 3.
3. **Offline remove**: `deleteDoc` does not settle while offline (Firebase docs). The row leaves the list at once and comes back with "Could not remove H.R. 1234. Try again." only on a rejection; the page never waits on the promise to stay usable. Test in Task 3.
4. **A ledger that spans days, or that cannot be read** (corrupt `localStorage` JSON): older rows show their date; an unreadable store shows the error state with Retry and is never cleared or overwritten as a side effect. Test in Task 4.
5. **Narrow windows (375 px) and long titles**: nav stacks above the content, header buttons wrap, tables scroll inside their card, the add dialog fits, no overlap, every control stays 44 px. Playwright "phone" project in Tasks 2–4.

---

## File map and parallel work

| Task | Files it may touch | Runs alongside |
| --- | --- | --- |
| 1. Shared data and helpers | `packages/core/src/{record,ledger,csv,index}.ts`, `packages/core/test/{record,ledger,csv}.test.ts`, `functions/src/lookupBill.ts`, `functions/test/lookupBill.test.ts` | nothing (blocks 2–4) |
| 2. Shell, routes, both packagings, test harness | `packages/ui/src/shell/*`, `packages/ui/src/{ModelStatusChip,download,index}.ts(x)`, outer wrapper only of `packages/ui/src/{docket/DocketPage,ledger/LedgerPage,bill/BillPage}.tsx`, `packages/ui/test/{AppShell,DeviceNote,contrast}.test.tsx`, `apps/web/**` except `apps/web/e2e/{docket,ledger}.spec.ts`, `apps/extension/{watches,settings}.html`, `apps/extension/src/pages/*`, `apps/extension/vite.config.ts`, root `package.json`, `pnpm-lock.yaml`, `.github/workflows/ci.yml` | nothing (blocks 3–4) |
| 3. Docket | `packages/ui/src/docket/*` (not `data.ts`), `packages/ui/test/{DocketPage,docketRows,addBill}.test.ts(x)`, `apps/web/e2e/docket.spec.ts`, `docs/qa/2026-11-30/0c-docket-*` | Task 4 |
| 4. Privacy ledger | `packages/ui/src/ledger/*`, `packages/ui/test/{LedgerPage,ledgerFormat}.test.ts(x)`, `apps/web/e2e/ledger.spec.ts`, `docs/qa/2026-11-30/0c-ledger-*` | Task 3 |
| 5. Records and docs | `README.md`, `docs/decisions/025…032-*.md`, `docs/LEARNING-LOG.md`, `.superpowers/sdd/2026-11-29-full-product/GAP-LIST.md`, `.superpowers/sdd/HANDOFF-2026-11-28.md` | nothing (after 3 and 4) |

Tasks 3 and 4: each builder starts a worktree from Task 2's commit; the two branches merge without conflicts because the file sets are disjoint.

## Not in this plan

Bill page tabs and header (0D); Settings, Onboarding, Topic watches, Legislator, Clients screens (later plans; D2 placeholders only); reading trail recording (D4); ledger filter, retention, docket sort, live docket updates and nightly sync (PRD items with no design; phase with the nightly job); the D1(b) bridge.

---

### Task 1: Shared data and helpers

**Files:**
- Modify: `packages/core/src/record.ts`, `packages/core/src/ledger.ts`, `packages/core/src/index.ts`, `functions/src/lookupBill.ts:80`
- Create: `packages/core/src/csv.ts`
- Test: `packages/core/test/record.test.ts`, `packages/core/test/ledger.test.ts`, `packages/core/test/csv.test.ts`, `functions/test/lookupBill.test.ts`

**Interfaces:**
- Produces: `BillRecord.policyArea?: string | null` (optional, so cached records and test literals stay valid; `fromCongressGov` sets `str(obj(bill.policyArea).name)`, `fromOpenStates` sets `null`). Skip if the owner picks D3(b).
- Produces: `type LedgerTotals = { onDevice: number; cloud: number; lookups: number; articleTextSent: number }`; `totalsOf(rows: readonly LedgerRow[]): LedgerTotals` (today's `totals()` body, moved; `totals()` becomes `totalsOf(await store.read())`); `startOfWeek(now: Date): number` (Monday 00:00 local time, epoch ms).
- Produces: `toCsv(rows: readonly (readonly string[])[]): string` — first row is the header; RFC 4180 quoting (quote a cell containing `,` `"` CR or LF; double inner quotes); CRLF line ends and a final CRLF; leading UTF-8 BOM `﻿`; a cell starting with `=`, `+`, `-`, `@`, tab or CR is prefixed with `'` (spreadsheet formula guard).

- [ ] **Step 1: Write the failing tests.** `record.test.ts`: `fromCongressGov(...)` on the `congress-hr1` fixtures → `policyArea === "Economics and Public Finance"`; `fromOpenStates(ab50)` → `policyArea === null`. `ledger.test.ts`: `totalsOf` gives the same result as `totals()` on the existing fixture rows; `startOfWeek(new Date(2026, 10, 30, 12))` (a Monday) → `new Date(2026, 10, 30).getTime()`; `startOfWeek(new Date(2026, 11, 6, 23, 59))` (Sunday) → same value. `csv.test.ts`: `toCsv([["Bill","Title"],["H.R. 1","A, B"]])` === `"﻿Bill,Title\r\nH.R. 1,\"A, B\"\r\n"`; `'Say "hi"'` → `"Say ""hi"""`; `"=SUM(A1)"` → `'=SUM(A1)`; `"-5"` → `'-5`. `lookupBill.test.ts`: a cached record younger than 6 hours with `otherTitles` but no `policyArea` key is refetched; one with `policyArea: null` is served from cache.
- [ ] **Step 2: Run** `npx vitest run packages/core/test/record.test.ts packages/core/test/ledger.test.ts packages/core/test/csv.test.ts functions/test/lookupBill.test.ts` — Expected: the new tests FAIL.
- [ ] **Step 3: Implement** the three units above; in `lookupBill.ts` extend the cache check to `Array.isArray(cached.otherTitles) && "policyArea" in cached`.
- [ ] **Step 4: Run** `pnpm test && pnpm typecheck` — Expected: all pass.
- [ ] **Step 5: Commit** `feat(core): official policy area on records, ledger totals by week, CSV writer`. Note in the message: `lookupBill` needs a redeploy (owner's go-ahead) before topics appear.

### Task 2: Shell, routes, both packagings, test harness

**Files:**
- Create: `packages/ui/src/shell/AppShell.tsx`, `packages/ui/src/shell/DeviceNote.tsx`, `packages/ui/src/shell/PlannedPage.tsx`, `packages/ui/src/shell/NotFoundPage.tsx`, `packages/ui/src/download.ts`
- Modify: `packages/ui/src/ModelStatusChip.tsx` (export the text map), `packages/ui/src/index.ts`, outer element of `docket/DocketPage.tsx`, `ledger/LedgerPage.tsx`, `bill/BillPage.tsx` (`<main className="mx-auto max-w-5xl px-6 py-8 …">` → `<div className="flex flex-col gap-5">`; the shell owns `<main>` and its padding)
- Create: `apps/web/src/services.ts`, `apps/web/src/App.tsx`, `apps/web/src/routes.ts`; Modify: `apps/web/src/main.tsx` (render `<App services={services} pathname={location.pathname} />` only), `apps/web/tsconfig.json` (include `e2e`, `playwright.config.ts`, `vite.e2e.config.ts`)
- Create: `apps/web/playwright.config.ts`, `apps/web/vite.e2e.config.ts`, `apps/web/e2e/fakeServices.ts`, `apps/web/e2e/shell.spec.ts`
- Create: `apps/extension/watches.html`, `apps/extension/settings.html`, `apps/extension/src/pages/watches.tsx`, `apps/extension/src/pages/settings.tsx`; Modify: `apps/extension/src/pages/{docket,ledger,bill}.tsx`, `apps/extension/vite.config.ts` (two inputs)
- Modify: root `package.json` (devDependency `@playwright/test`, script `"test:e2e": "playwright test -c apps/web/playwright.config.ts"`), `.github/workflows/ci.yml` (after the build step: `pnpm exec playwright install --with-deps chromium`, then `pnpm test:e2e`)
- Test: `packages/ui/test/AppShell.test.tsx`, `packages/ui/test/DeviceNote.test.tsx`, `packages/ui/test/contrast.test.ts`, `apps/web/test/routes.test.ts`, `apps/web/test/App.test.tsx`

**Interfaces:**
- Consumes: `totalsOf`, `startOfWeek`, `LedgerTotals` (Task 1).
- Produces (`@sidebar/ui`):
  - `type NavKey = "docket" | "watches" | "ledger" | "settings"`; `interface NavItem { key: NavKey; label: string; href: string }`; `navItems(hrefs: Record<NavKey, string>): NavItem[]` (design order and labels: "Docket", "Topic watches", "Privacy ledger", "Settings").
  - `AppShell(props: { current: NavKey | null; items: readonly NavItem[]; note?: ReactNode; account?: ReactNode; message?: string | null; children: ReactNode })` — renders the inventory's shell; `current` gets `aria-current="page"`; `note` sits under the items, `account` at the bottom of the nav; `message` is a HeroUI `Alert` with `role="status"` at the top of main.
  - `DeviceNote(props: { ledger: Pick<Ledger, "list">; modelStatus: () => Promise<ModelStatus>; scope: "extension" | "website"; now?: () => Date })`.
  - `modelStatusText(status: ModelStatus | "checking"): string` (the existing `TEXT` map in `ModelStatusChip.tsx`).
  - `PlannedPage(props: { page: "watches" | "settings"; docketHref: string })`; `NotFoundPage(props: { docketHref: string })`.
  - `downloadText(filename: string, text: string, type: string): void` (Blob + object URL + temporary `<a download>`; revoke the URL after the click).
  - Final page props, used unchanged by Tasks 3 and 4: `DocketPageProps { loadEntries(): Promise<DocketEntry[]>; lookupBill(billId: string): Promise<BillRecord>; addBill(record: BillRecord): Promise<void>; removeBill(billId: string): Promise<void>; billHref(billId: string): string; now?: () => Date }`; `LedgerPage(props: { ledger: Ledger; note?: string; now?: () => Date })`.
- Produces (`apps/web`): `type Route = { name: "docket" | "ledger" | "watches" | "settings" | "not-found" } | { name: "bill"; billId: string }`; `matchRoute(pathname: string): Route`; `WEB_NAV = navItems({ docket: "/", watches: "/watches", ledger: "/ledger", settings: "/settings" })`; `interface Services { ledger: Ledger; ready(): Promise<{ message: string | null }>; watchUser(cb: (u: { email: string | null; hasGoogle: boolean } | null) => void): () => void; signInWithGoogle(): Promise<{ message: string | null; docketChanged: boolean }>; loadEntries(): Promise<DocketEntry[]>; lookupBill(billId: string): Promise<BillRecord>; addBill(record: BillRecord): Promise<void>; removeBill(billId: string): Promise<void>; markSeen(record: BillRecord): Promise<void>; modelStatus(): Promise<ModelStatus>; summarize: typeof summarizeOfficial; cloud: CloudOption }`; `App(props: { services: Services; pathname: string })`.
- `services.ts` moves today's `main.tsx` wiring (pass sign-in, `ensureSignedIn`, `google()`, `signInToExistingGoogle`, `listDocket`, `saveBill`, `removeBill`, `markSeen`, `cloud`) behind `Services` without changing behaviour or ledger rows (decision 021). `vite.e2e.config.ts` = `vite.config.ts` plus `resolve.alias` `{ find: /^\.\/services$/, replacement: <abs path to e2e/fakeServices.ts> }`.

Copy (all NEW unless noted):
- **DeviceNote**, extension: `${modelStatusText(status)}. Article text sent this week: ${n === 0 ? "none" : n === 1 ? "once, with your approval" : `${n} times, with your approval`}.` ("…none." is the design's exact sentence.) Website (D1a): `${modelStatusText(status)}. Article text sent from this website this week: none.` (same counting). While checking: "Checking the on-device model." If the ledger cannot be read, the second sentence is left out. `n = totalsOf(rows.filter(r => r.at >= startOfWeek(now))).articleTextSent`. Green box when `available`, grey otherwise. Shown on the Docket only, as designed.
- **PlannedPage "watches"**: H1 "Topic watches"; subtitle "Follow an issue without knowing a bill number." (the design's line without "Checked every night.", which is not true yet); card: "Topic watches are not built yet. Until then, save bills from the Sidebar panel or add them to your docket by number." Link "Go to your docket".
- **PlannedPage "settings"**: H1 "Settings"; card: "This page is not built yet. AI mode and cloud consent are in Settings inside the Sidebar panel in Google Chrome." Link "Go to your docket".
- **NotFoundPage**: H1 "Page not found"; "There is no Sidebar page at this address."; Link "Go to your docket".
- **Account** (website): KEPT — "Signed in as {email}" / "Sign in with Google" and every decision-021 message.
- **Website ledger note** (D1a), passed by `App.tsx` as `LedgerPage`'s `note`: "This list covers this website only. The Sidebar extension keeps its own privacy ledger; open it from the panel with View privacy ledger." The extension passes no note.

`fakeServices.ts` (the visual and end-to-end fixture; Tasks 3 and 4 rely on it as written here): `ready` → no message; user signed in with Google as `reader@example.com`; `modelStatus` → `"available"`; `loadEntries` → the seven design bills (`us-119-hr-1234`, `us-119-s-456`, `wi-2025-sb-301`, `wi-2025-ab-50`, `wi-2025-sb-212`, `us-119-hr-2210`, `wi-2025-ab-118`); `lookupBill` → records with the design's titles, chambers, stages and latest-action dates (year 2026, except S. 456 on 2025-10-02 and H.R. 2210 on 2025-09-14), `policyArea` "Health" for H.R. 1234 and S. 456, "Education" for H.R. 2210, `null` for Wisconsin; H.R. 1234's saved `lastSeen` is its 2025 introduction action and its latest is "Reported by the Committee on Energy and Commerce" on 2026-11-19 (moved); AB 50's saved `lastSeen` is its referral and its latest is "Public hearing held" on 2026-11-24, same stage (new); `us-119-hr-5` resolves to "Sample Records Act" (introduced 2026-11-02, policy area "Government Operations and Politics"); `us-119-s-999` rejects with `{ code: "functions/not-found" }`; `wi-2025-ab-404` rejects with `{ code: "functions/internal" }`; `addBill`/`removeBill` resolve; `removeBill("wi-2025-sb-212")` rejects. A query parameter `?fake=loading|empty|error` (read once by `fakeServices.ts`, never present in production code) makes `loadEntries` and `ledger.list` never settle, return `[]`, or reject, so the non-success states can be screenshotted. `ledger` = `createLedger(memoryStore())` seeded with the six design rows on 2026-11-30 at 9:42, 9:42, 9:42, 9:43, 10:05, 10:07 AM local (wheres as the design; the 10:07 cloud row has `door: "private"`, `group: "ask-1"`) plus one lookup row on 2026-11-28 at 4:15 PM. Every spec fixes the clock: `await page.clock.setFixedTime(new Date(2026, 10, 30, 12))`.

`playwright.config.ts`: `testDir: "e2e"`, `webServer: { command: "pnpm exec vite --config vite.e2e.config.ts --port 4173 --strictPort", url: "http://localhost:4173", reuseExistingServer: !process.env.CI }`, `use.baseURL` the same URL, projects `desktop` (viewport 1360 × 900, the canvas size) and `phone` (375 × 812), Chromium only.

- [ ] **Step 1: Write the failing tests.** `routes.test.ts`: `/` → docket; `/ledger` and `/ledger/` → ledger; `/watches`, `/settings`; `/bill/us-119-hr-1` → bill with that ID; `/bill/US 1` and `/nope` → not-found. `AppShell.test.tsx`: `getByRole("navigation", { name: "Main" })` holds four links in design order with the given hrefs; only the current one has `aria-current="page"`; each link is at least 44 px (`min-h-11` class); `note` and `account` render inside the nav; `message` renders with `role="status"`. `DeviceNote.test.tsx`: available + no rows this week → "On-device model ready. Article text sent this week: none."; one grouped private cloud row this week and one last week → "…once, with your approval."; `downloading` → grey box, "On-device model downloading. …"; website scope wording; a ledger whose `list` rejects → only the first sentence. `contrast.test.ts`: WCAG ratio ≥ 4.5 for each pair: `#475467`/`#FFFFFF`, `#344054`/`#FFFFFF`, `#475467`/`#F6F7F9`, `#163BA6`/`#E3ECFF`, `#0B6B50`/`#E3F4EE`, `#7A3A05`/`#FDF0E1`, `#344054`/`#F0F2F5`, `#D0D5DD`/`#101828`, `#FFFFFF`/`#101828`, `#FFFFFF`/`#1F4FD8`. `App.test.tsx` (fake `Services`): each route renders its H1 inside the shell with the right current item ("bill" → Docket current); the website account line shows; the Docket route shows the DeviceNote, the Ledger route does not. `e2e/shell.spec.ts`: direct loads of `/ledger`, `/watches`, `/settings`, `/bill/us-119-hr-1234`, `/nope` each show their heading and current item; clicking "Privacy ledger" lands on `/ledger`; at 375 px the nav sits above the H1 (`nav.boundingBox().y < h1.boundingBox().y`) and nothing overflows the page width (`document.documentElement.scrollWidth <= 375`); keyboard: from the top, Tab reaches Docket, Topic watches, Privacy ledger, Settings, then the account button, then the page's first control.
- [ ] **Step 2: Run** `npx vitest run packages/ui/test apps/web/test` and `pnpm test:e2e shell` — Expected: the new tests FAIL.
- [ ] **Step 3: Implement** the units in the Interfaces block. Extension pages: wrap each in `AppShell` with `navItems({ docket: "docket.html", watches: "watches.html", ledger: "ledger.html", settings: "settings.html" })`; `docket.tsx` passes `addBill = (r) => saveBill(db, uid, r, ledger)` and `removeBill = (id) => removeBill(db, uid, id, ledger)` (uid from `ensureSignedIn()`) and `note={<DeviceNote ledger={ledger} modelStatus={getModelStatus} scope="extension" />}`; no account control in the extension. Website ledger route passes D1(a)'s note (Task 4 renders it).
- [ ] **Step 4: Run** `pnpm test && pnpm typecheck && pnpm -r build && pnpm test:e2e shell` — Expected: all pass; `apps/extension/dist` contains `watches.html` and `settings.html`.
- [ ] **Step 5: Deep links on Hosting without deploying:** `npx -y firebase-tools@latest emulators:exec --only hosting --project demo-sidebar "curl -s -o /dev/null -w '%{http_code}' http://127.0.0.1:5000/ledger && curl -s http://127.0.0.1:5000/bill/us-119-hr-1 | grep -c 'id=\"root\"'"` — Expected: `200` and `1`.
- [ ] **Step 6: Shell against the designs.** Playwright desktop screenshot of `/ledger` (fake services) saved as `docs/qa/2026-11-30/0c-shell-desktop.png`; open the rendered designs at the URL in `mockups/README.md` with ego-browser at 1360 × 900 and screenshot the Ledger board. Compare the nav region, and measure with `page.evaluate(getComputedStyle)`: nav width 220–222 px, link height 44 px, wordmark 20px 600 Space Grotesk, current link background `rgb(227, 236, 255)` and colour `rgb(22, 59, 166)`, nav right border `rgb(228, 231, 236)`, main padding 32px 40px. A mismatch is: any copy not in the design and not marked NEW or KEPT; any order or alignment difference; any size more than 2 px off; any colour not the design's hex. HeroUI's own focus ring and press styles are not mismatches. Fix and repeat until none.
- [ ] **Step 7: Commit** `feat(web): left-navigation shell, routes and placeholders on the website and in the extension; Playwright harness`

### Task 3: Docket

**Files:**
- Modify: `packages/ui/src/docket/DocketPage.tsx`
- Create: `packages/ui/src/docket/rows.ts`, `packages/ui/src/docket/addBill.ts`, `packages/ui/src/docket/ChangedStrip.tsx`, `packages/ui/src/docket/AddBillDialog.tsx`, `packages/ui/src/docket/DocketTable.tsx`
- Test: `packages/ui/test/docketRows.test.ts`, `packages/ui/test/addBill.test.ts`, `packages/ui/test/DocketPage.test.tsx` (keep the two existing tests), `apps/web/e2e/docket.spec.ts`

**Interfaces:**
- Consumes: `DocketPageProps` (Task 2, unchanged), `BillRecord.policyArea`, `toCsv` (Task 1), `downloadText` (Task 2), existing `changedSince`, `stageFromRecord`, `stageLabel`, `parseBillId`, `displayNumber`, `formatBillId`, `findBillCandidates`, `congressForDate`, `wiSessionForDate`, `ordinal`.
- Produces (`rows.ts`): `interface DocketRow { entry: DocketEntry; record: BillRecord | null }`; `rowNumber(row: DocketRow): string`; `chamberLabel(r: BillRecord): string` ("U.S. House", "U.S. Senate", `Wisconsin ${originChamber ?? "Legislature"}`); `shortDate(iso: string | null, now: Date): string` ("Nov 19" this year, "Nov 19, 2025" other years, "" for null or malformed); `type StageKey = "introduced" | "committee" | "one-chamber" | "both-chambers" | "law" | "vetoed" | "failed"`; `stageKey(s: StageResult): StageKey`; `STAGE_OPTIONS: readonly { key: StageKey | "any"; label: string }[]`; `interface DocketFilter { query: string; place: "all" | "us" | "wi"; stage: StageKey | "any" }`; `filterRows(rows: readonly DocketRow[], f: DocketFilter): DocketRow[]`; `groupRows(rows: readonly DocketRow[]): { topic: string; rows: DocketRow[] }[]`; `stageAsOf(r: BillRecord, isoDate: string): StageResult`; `changeLine(entry: DocketEntry, r: BillRecord, now: Date): string | null`; `docketCsv(rows: readonly DocketRow[]): string`.
- Produces (`addBill.ts`): `parseTypedNumber(text: string, now: Date): { ok: true; billId: string; label: string } | { ok: false; message: string }`; `type AddResult = { kind: "saved"; record: BillRecord; message: string } | { kind: "invalid" | "already" | "not-found" | "error"; message: string }`; `addByNumber(text: string, d: { now: Date; savedIds: ReadonlySet<string>; lookupBill(id: string): Promise<BillRecord>; addBill(r: BillRecord): Promise<void> }): Promise<AddResult>`.

What each control does with real data:
- **Search** (`SearchField`, label "Search docket" visually hidden, placeholder "Search by number or title"): case-insensitive; matches `rowNumber` and the bill ID with dots and spaces removed ("hr1234" finds "H.R. 1234"), and `shortTitle` or `title`.
- **All / Federal / Wisconsin** (`ToggleButtonGroup selectionMode="single" disallowEmptySelection isDetached aria-label="Jurisdiction"`, ids `all`, `us`, `wi`): filters by the bill ID's jurisdiction (works for failed lookups too).
- **Stage** (`Select`, visually hidden `Label` "Stage", trigger text `Stage: ${label}`, "Stage: any" by default; options: Any, Introduced, In committee, Passed one chamber, Passed both chambers, Became law, Vetoed, Did not pass): filters by `stageKey(stageFromRecord(record))`; rows without a record show only under Any.
- **Groups**: `groupRows` — heading is `record.policyArea`, else "No official topic" (NEW); groups A–Z with "No official topic" last; rows newest latest-action first. Rendered with uppercase CSS as designed. (D3(b): one group with no heading.)
- **Rows** (`Table` per group, `aria-label` = the group heading, header columns "Bill", "Title", "Where", "Stage", "Last action" visually hidden, measurements from the inventory, `Table.Row href={billHref(id)}`; the number cell is a HeroUI `Link` to the same href for screen readers). Cells: `rowNumber`, `shortTitle ?? title` (or "Could not reach the official record"), `chamberLabel`, `stageLabel(record, stage)`, `shortDate(latestAction.date)`.
- **Remove** (D6a): sixth cell, tertiary `Button` "Remove", `aria-label` `Remove ${number} from your docket`. `AlertDialog`: heading `Remove ${number} from your docket?`; body "Its bill number is deleted from your account. You can add it again by number."; buttons "Cancel", "Remove" (NEW). On confirm the row leaves the list at once, `removeBill(id)` runs without being awaited for the UI; a rejection puts the row back and shows `Could not remove ${number}. Try again.` (NEW).
- **Add bill by number** (primary; `Modal`): heading "Add bill by number"; `TextField` label "Bill number", placeholder "H.R. 1234 or AB 50", `Description` `Sidebar checks the official record for the current session: the ${ordinal(congress)} Congress or the ${s}–${s + 1} Wisconsin session.`; buttons "Cancel" and "Add to docket" (pending label "Checking the official record…"). Flow `addByNumber`: parse → already saved → `lookupBill` → `addBill`; on success close, add the row, status "Saved {number}. Only the bill number was sent." All other text NEW. Messages: empty "Enter a bill number, such as H.R. 1234 or AB 50."; no number "That does not look like a bill number. Try H.R. 1234, S. 456, AB 50 or SB 301."; several "Enter one bill number at a time."; ambiguous (`candidate.ambiguous`) `Senate Bill ${n} can mean Congress or Wisconsin. Write S. ${n} for Congress or SB ${n} for Wisconsin.`; already `${label} is already in your docket.`; `functions/not-found` `The official record has no ${label}. Check the number.`; `functions/resource-exhausted` "Too many lookups for now. Nothing was saved. Try again in a few minutes."; any other lookup error "Could not reach the official record. Nothing was saved. Try again."; save error "Found the bill, but could not save it. Try again." `label` = "H.R. 1234, 119th Congress" or "AB 50, Wisconsin 2025–2026 session". A parse is valid only when the input holds exactly one candidate and nothing else but spaces and punctuation.
- **Download CSV**: all saved bills regardless of filters; `docketCsv` columns "Bill", "Title", "Where", "Stage", "Last action date" (ISO), "Last action", "Topic", "Official record" (URL); filename `sidebar-docket-YYYY-MM-DD.csv`; disabled when the docket is empty.
- **Changed strip** (`ChangedStrip`): items are rows with a record and `changedSince(...).changed`, newest first; each links to `billHref`. `changeLine`: if `lastSeenActionDate` is null or the stage label differs between `stageAsOf(record, lastSeenActionDate)` (actions dated on or before it, `lawNumber` ignored) and the current stage → `Moved: ${before} → ${now}, ${shortDate}` (design wording, built by code from official stage names); otherwise `New: ${latestAction.text}, ${shortDate}` with the official text cut at 120 characters plus "…". "Last looked" = the last bill-page open or the save, both of which write `lastSeen` today; viewing the docket does not.
- **Subtitle**: `${n} bill${n === 1 ? "" : "s"} saved.` (NEW).

Four states (page; NEW unless KEPT):
- Loading: KEPT line "Checking each saved bill against the official record…" with skeletons shaped as the page: one 88 px strip block, one 44 px filter bar, five 48 px rows. `aria-busy="true"`.
- Empty: KEPT "Your docket is empty" / "Open a news story, click Sidebar in the toolbar, read the article, then click Save to docket on a bill." Strip and filters hidden; Download CSV disabled; Add bill by number stays.
- Error (the list itself failed): KEPT "Could not load your docket" / "Your saved bills are safe. Check your connection and try again." / Retry.
- Success: as designed. Filtered to nothing: "No saved bill matches this search." with a secondary "Clear search and filters".

Four states (strip): loading = the page skeleton's strip block; empty = the strip with its title and "Nothing has changed since you last looked."; error = `Could not check ${n} bill${n === 1 ? "" : "s"} for changes.` with a secondary Retry that reloads the page data (shown beside any items that did load); success = the items.

- [ ] **Step 1: Write the failing tests.** `docketRows.test.ts`: `shortDate("2026-11-19", new Date(2026,10,30))` = "Nov 19"; `"2025-10-02"` → "Oct 2, 2025"; `null` → "". `chamberLabel` for a House, a Senate, a Wisconsin Assembly record, and a Wisconsin record with no origin ("Wisconsin Legislature"). `filterRows`: "hr1234" finds H.R. 1234; "insulin" finds it by title; place `wi` keeps only `wi-` IDs including a failed lookup; stage `committee` drops the failed lookup. `groupRows` on the fixture: "Education", "Health", then "No official topic", rows newest latest-action first. `changeLine` for the fixture H.R. 1234 → "Moved: Introduced → Reported by committee, Nov 19"; for AB 50 → "New: Public hearing held, Nov 24"; for an unchanged bill → null; a 300-character action text is cut to 120 + "…". `docketCsv`: header row exact; a failed lookup row has its number and "Could not reach the official record". `addBill.test.ts`: every Review Focus 2 input with its exact message; "  s. 456 " → `us-119-s-456`; "AB50" → `wi-2025-ab-50`; an ID in `savedIds` → `already` and `lookupBill` not called; not-found, resource-exhausted and internal errors map to their messages and `addBill` is not called; success calls `addBill` with the looked-up record. `DocketPage.test.tsx` (fakes): the four page states with their copy; strip empty and error states; Remove → dialog → row gone; a rejecting `removeBill` puts the row back with the message; roles: `searchbox` named "Search docket", the jurisdiction group (whatever role React Aria renders for a single-selection `ToggleButtonGroup`; assert by accessible name "Jurisdiction" and each button's pressed/checked state), button "Stage: any", one table per group named by its heading, every Remove button named with its bill number.
- [ ] **Step 2: Run** `npx vitest run packages/ui/test` — Expected: the new tests FAIL; the two existing DocketPage tests still PASS.
- [ ] **Step 3: Implement** with the HeroUI components named above, measurements from the inventory.
- [ ] **Step 4: Run** `pnpm test && pnpm typecheck && pnpm -r build` — Expected: all pass.
- [ ] **Step 5: Write `e2e/docket.spec.ts`** (both projects): load `/`; three groups and the strip's two lines appear; type "insulin" → one row; clear, press Federal → three rows; Add "AB 50" → "AB 50, Wisconsin 2025–2026 session is already in your docket."; Add "S. 999" → the not-found message; Add "H.R. 5" → dialog closes, row "Sample Records Act" appears, status shows; Download CSV → `page.waitForEvent("download")`, file starts with the BOM and the exact header; Remove SB 212 → row returns with "Could not remove SB 212. Try again."; click the H.R. 1234 row → URL `/bill/us-119-hr-1234`; keyboard order after the nav: Download CSV, Add bill by number, the two strip links, search, All, Federal, Wisconsin, Stage, first row. Run `pnpm test:e2e docket` — Expected: PASS.
- [ ] **Step 6: Against the design.** Playwright desktop screenshot of `/` → `docs/qa/2026-11-30/0c-docket-desktop.png`, phone → `0c-docket-phone.png`, and `/?fake=loading|empty|error` → `0c-docket-{loading,empty,error}.png`; check each state's copy against this task's strings exactly. Compare with the Docket board of the rendered designs at 1360 × 900, region by region (shell, header row, strip, filter row, each group, rows), and measure: H1 30px/600, buttons 44 px, strip border `rgb(201, 216, 255)`, filter controls 44 px, selected toggle background `rgb(227, 236, 255)`, row padding 14px 20px, number 15px Space Grotesk 600, date right-aligned. Mismatch rule as in Task 2. Expected differences only: real topic names, NEW wording, the Remove cell, stage words (contradiction 2).
- [ ] **Step 7: Commit** `feat(docket): search, filters, add by number, remove, CSV, topic groups and the changed strip, matching the design`

### Task 4: Privacy ledger

**Files:**
- Modify: `packages/ui/src/ledger/LedgerPage.tsx`
- Create: `packages/ui/src/ledger/format.ts`, `packages/ui/src/ledger/ReadingTrail.tsx`
- Test: `packages/ui/test/ledgerFormat.test.ts`, `packages/ui/test/LedgerPage.test.tsx` (update the existing five tests to the new copy), `apps/web/e2e/ledger.spec.ts`

**Interfaces:**
- Consumes: `LedgerPage` props (Task 2), `Ledger.list`, `Ledger.totals` (unchanged API; counts per Task 1's `totalsOf`: on-device = rows with `where "on-device"`; cloud = `where "cloud"`; lookups = `where "lookup"`; article text sent = private-door rows not on the device, one per approval group), `toCsv`, `downloadText`.
- Produces (`format.ts`): `ledgerTime(at: number, now: Date): { day: string | null; time: string }` (`time` "9:42 AM" in local time; `day` null on the same local day, "Nov 28" earlier this year, "Nov 28, 2025" other years); `whereWord(w: Where): "On-device" | "Cloud" | "Lookup" | "Account"`; `ledgerCsv(rows: readonly LedgerRow[]): string` (columns "Time" ISO 8601 UTC, "Task", "Ran where", "What left this device"; newest first, as stored).
- Produces: `ReadingTrail()` (D4a static section).

Page content:
- Header: H1 "Privacy ledger"; subtitle "Every AI call and every request, and exactly what was sent."; second line 13px `#475467`, KEPT: "Firebase's own background traffic, such as keeping you signed in, is not listed."; then `note` when given (the website passes D1a's sentence, defined in Task 2; NEW).
- Buttons: "Export log" → `ledgerCsv` downloaded as `sidebar-privacy-ledger-YYYY-MM-DD.csv`; "Clear log" → `AlertDialog`: heading "Clear the privacy ledger?"; body "This deletes every row stored here. It cannot be undone. Use Export log first if you want a copy."; buttons "Cancel", "Clear log" (danger) (NEW). Both disabled while loading, on error and when empty.
- Totals: four HeroUI `Card`s with the design's labels ("Public record lookups", not today's "Public lookups") and colours.
- Table: HeroUI `Table`, `aria-label` "Every request Sidebar's code made" (KEPT), visible header row as designed; time cell `<time dateTime={ISO}>` showing `day` on its own line above `time` when not today; badge = `whereWord` with the design's badge colours ("Account" uses the lookup grey).
- Reading trail (D4a): the designed card, heading, chip "Stored on this device only", line "Which articles led you to which bills." and the empty text "Sidebar does not keep a reading trail yet. When it does, the list will stay on this device." (NEW; the design's "Not synced unless you turn that on in Settings." returns with phase 2).

Four states (NEW unless KEPT):
- Loading: "Reading the privacy ledger on this device…" with four tile skeletons (88 px) and six row skeletons (44 px).
- Empty: tiles at 0; table card replaced by "Nothing has been logged yet" / "Each time Sidebar runs a model or sends a request, a row appears here with exactly what was sent."
- Error (`list` or `totals` rejects): "Could not read the privacy ledger" / "Nothing was deleted. The log is still stored on this device." / Retry. Never calls `clear`.
- Success: as designed.

- [ ] **Step 1: Write the failing tests.** `ledgerFormat.test.ts`: `ledgerTime(new Date(2026,10,30,9,42).getTime(), new Date(2026,10,30,12))` → `{ day: null, time: "9:42 AM" }`; Nov 28 4:15 PM → `{ day: "Nov 28", time: "4:15 PM" }`; a 2025 date → day "Nov 28, 2025"; `whereWord` for all four; `ledgerCsv` header exact and a `sent` with a comma quoted. `LedgerPage.test.tsx`: totals "Ran on this device", "Sent to the cloud", "Public record lookups", "Article text sent" with values computed from fake rows (account rows excluded, as the existing test checks); a grouped private cloud row counts once; the table has columns Time, Task, Ran where, What left this device and a `time` element with `dateTime`; Clear log opens a dialog and clears only after "Clear log" is pressed, Cancel clears nothing; the four states with their copy; a `list` that rejects shows the error and `clear` is never called; Export log and Clear log disabled when empty; the reading-trail section shows its heading, chip and empty text; the note renders when given.
- [ ] **Step 2: Run** `npx vitest run packages/ui/test/ledgerFormat.test.ts packages/ui/test/LedgerPage.test.tsx` — Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** `pnpm test && pnpm typecheck && pnpm -r build` — Expected: all pass.
- [ ] **Step 5: Write `e2e/ledger.spec.ts`** (both projects): `/ledger` shows tiles 3 / 1 / 2 / 1 from the fixture; seven rows, newest first, the Nov 28 row showing "Nov 28"; the website note; Export log → download with the exact header; Clear log → Cancel keeps rows; Clear log → Clear log → empty state and tiles at 0; keyboard: Export log, Clear log, then the table. Run `pnpm test:e2e ledger` — Expected: PASS.
- [ ] **Step 6: Against the design.** Screenshots `docs/qa/2026-11-30/0c-ledger-desktop.png`, `0c-ledger-phone.png` and `/ledger?fake=loading|empty|error` → `0c-ledger-{loading,empty,error}.png` (copy checked against this task's strings); compare with the Ledger board of the rendered designs at 1360 × 900, region by region (header, tiles, table header, rows, reading trail), and measure: tile values 32px Space Grotesk 600, tile backgrounds `rgb(227, 244, 238)`, `rgb(253, 240, 225)`, white, `rgb(16, 24, 40)`, header cells 12px 600 uppercase, badge 12px 600 with 4px 9px padding, trail chip colours. Mismatch rule as in Task 2. Expected differences only: real numbers and rows, NEW wording, KEPT second line, newest-first order (contradiction 4), the trail's empty state.
- [ ] **Step 7: Commit** `feat(ledger): export, clear with confirmation, design totals and time format, reading-trail section`

### Task 5: Records, README and gap list

**Files:**
- Modify: `README.md`, `docs/LEARNING-LOG.md`, `.superpowers/sdd/2026-11-29-full-product/GAP-LIST.md`, `.superpowers/sdd/HANDOFF-2026-11-28.md`
- Create: `docs/decisions/025-website-ledger-shows-its-own-rows.md`, `026-unbuilt-pages-say-so.md`, `027-docket-topics-from-the-official-policy-area.md`, `028-reading-trail-waits-for-settings.md`, `029-one-shell-for-website-and-extension.md`, `030-remove-a-bill-from-the-docket.md`, `031-plain-links-no-router.md`, `032-end-to-end-tests-with-fake-services.md` (rename or drop any whose decision the owner made differently; write what was actually chosen)

- [ ] **Step 1: Decision records**, one per decision, in the owner's format: **Decision** (one sentence); **Why this came up**; **Options** (2–3, each with its real cost, taken from "Decisions needed" above; 031: plain links vs React Router vs HeroUI `RouterProvider` with a small history hook; 032: Playwright with fake services vs Firebase emulators vs manual checks only); **What we chose and why** (name who made the call: Tarik for D1–D6, Claude for 031–032 unless Tarik overrules); **What we gave up**; **How we'll know if this was right** (checkable, e.g. 025: "a reader who used only the extension never sees the website claim a device-wide total"); **What actually happened** — left blank. Jargon only with a one-clause definition on first use (e.g. "a route (the part of the address after the site name)").
- [ ] **Step 2: README.** "Privacy design": the ledger bullet says the website and the extension each keep their own ledger on the device, both exportable, and that docket CSV and log export send nothing. "Setup for judges": the website's pages (Docket, Privacy ledger; Topic watches and Settings say they are not built yet) and that the extension's docket and ledger pages show the extension's own data. "Running locally": `pnpm test:e2e` (first run `pnpm exec playwright install chromium`). "Built with": `@playwright/test` and its exact version. "Repository layout": `apps/web/e2e`. "Where Firebase AI Logic runs": unchanged (no model call added) — state that in the commit message, not the README.
- [ ] **Step 3: Learning log** entry dated 2026-11-30: expected — one privacy ledger per computer that the website could show; happened — the website and the extension each keep their own, because a website cannot read an extension's storage without opening a door (`externally_connectable`) that any script on the site could also use; now believe — "on this device" has to name which copy, on every screen that states a total. "In my words:" left blank.
- [ ] **Step 4: Gap list and handoff:** mark the phase-0 shell, Docket and Ledger items done or still open, with the screenshots' paths and every remaining difference from the designs; list the redeploys waiting for the owner.
- [ ] **Step 5: Run** `pnpm test && pnpm typecheck && pnpm -r build && pnpm test:e2e` — Expected: all pass.
- [ ] **Step 6: Commit** `docs: plan 0C decisions, README, learning log and gap list`
- [ ] **Step 7: Ask the owner** before `firebase deploy --only functions:lookupBill` (topics) and `firebase deploy --only hosting:web`. After a go-ahead, repeat the Task 3 and Task 4 design comparisons on `https://sidebar-law.web.app` and in the reloaded extension, and record the results in the handoff.
