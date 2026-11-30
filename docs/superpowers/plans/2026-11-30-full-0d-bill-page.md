# Full Product 0D: Bill Page Header, Tabs, Overview and History Match the Design — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** The bill page (website `/bill/:id`, extension `bill.html?id=`) matches `mockups/BillPage.dc.html` for its header (place line, number and title, sponsor line with committee, Share menu, Official record), the four-tab bar, the Overview tab (stage timeline with a date under each stage, latest action, plain-language summary with its badge and consent) and the History tab (every official action, newest first). Second opinion and Lobbying get real tabs that say plainly they are not built yet (plan 0C decision D2's rule: honest placeholders over hidden navigation).

**Architecture:** Still "written once, packaged twice" (decision 003): one `BillPage` in `packages/ui/src/bill`, wrapped in the 0C `AppShell` by `apps/web/src/App.tsx` and `apps/extension/src/pages/bill.tsx`. Every fact is computed by code from the stored `BillRecord` (rule 4): stage dates and the history list are pure functions in `packages/core`, sharing one per-action classifier with `stageFromRecord` so the timeline and the stage label cannot disagree. No model call is added or changed; `SummaryBlock` and `CloudConsent` are reused as they are.

**Tech Stack:** React 19.3.1, `@heroui/react` 3.2.8 (`Tabs`, `Dropdown`, `Button`, `Skeleton`), `react-aria-components` 1.22.1 (under HeroUI), Tailwind CSS 4.3.5, Vitest 5.1.2 + Testing Library, `@playwright/test` (already pinned by 0C). No new dependency.

**Spec:** `mockups/BillPage.dc.html` (every line, including `renderVals()`), `mockups/README.md`, `CLAUDE.md` rules 4, 5, 7 and UX rules, `docs/PRD.md` §Web app 2 "Bill page", §6 "Export and share", §UX standards 3–5; `.superpowers/sdd/2026-11-29-full-product/{GAP-LIST,audit-B-web-built,audit-C-unbuilt-web}.md` (phase 0: "Bill page tab bar + header (committee, Share menu) + HISTORY tab + per-stage dates"); plan 0C (house style, decisions D2 and D5).

**Docs checked (2026-11-30):** HeroUI 3.2.8 has no Context7 index, so names come from the installed type definitions under `node_modules/.pnpm/@heroui+react@3.2.8_*/node_modules/@heroui/react/dist/components`: `Tabs` (`Tabs.Root` = `Tabs`, `.ListContainer`, `.List`, `.Tab`, `.Indicator`, `.Separator`, `.Panel`; `variant: "primary" | "secondary"`; props from React Aria `Tabs`), `Dropdown` (`.Root`, `.Trigger`, `.Popover`, `.Menu`, `.Item`, `.Section`, `.SubmenuTrigger`). `react-aria-components@1.22.1` `TabPanel` has `shouldForceMount`. Congress.gov API (`LibraryOfCongress/api.congress.gov` README and `Documentation/BillEndpoint.md`): default page 20 results, `limit` at most 250; action fields `actionDate`, `actionTime`, `text`, `type`, `actionCode`, `sourceSystem`, `committees`, `recordedVotes`, `calendarNumber`; no documented sort order — the stored fixture `packages/core/test/fixtures/congress-hr1-actions.json` (59 actions, `pagination.count` 59) is newest first and holds 4 exact date-and-text duplicates (the same action from two source systems, e.g. "Became Public Law No: 119-21." under codes `E40000` and `36000`). Open States v3 OpenAPI (`v3.openstates.org/openapi.json`): `BillAction` = `id`, `organization`, `description`, `date`, `classification`, `order`, `related_entities`; `include=actions` returns all of a bill's actions (`page`/`per_page` page bills, not actions); fixture `openstates-wi-2025-ab50.json` (77 actions) is oldest first.

**Finding that shapes the plan:** full action history is already stored. `functions/src/upstream.ts:85` asks Congress.gov for `actions&limit=250`; `fromCongressGov` and `fromOpenStates` keep every action in `BillRecord.actions` (`date`, `text`, `code`, `classification`, `chamber`). So **no change to `lookupBill`, the cache shape, Firestore rules or the record type, and no Functions redeploy.** The only ceiling is a federal bill with more than 250 actions (D1 handles it honestly). Committee of referral comes from the existing `referralCommittee(actions)` in `packages/core/src/committee.ts`.

---


> **Owner approval (2026-11-30, 11:03 CST, Tarik, AskUserQuestion):** every routine decision in this plan takes its RECOMMENDED option. Cross-plan rulings: topic watches are stored in the reader's account as the opt-in, checked nightly on the server (3a W1); the "Moved" and "Hearing" tags are GREY with the word, because amber is reserved for cloud sends (overrides the designs; 3a W6 and 5 D5). Build now (before the ~3:15 PM CST freeze): 0D bill page, 2a settings + onboarding, 0E highlights; the rest after submission.

## Decisions needed from the owner

Recommendation first. Tasks are written for the recommendations; where another choice changes a task, the task says so.

**D1. How far back the History tab goes.**
- **(a) Recommended: every action the stored record holds, newest first, exact duplicates (same date and text) shown once.** Open States gives every Wisconsin action; Congress.gov gives up to 250. When a federal record holds exactly 250, a line says so and links the official record. Cost: a long bill shows a long list (on its own tab); the 250 case is not exact.
- **(b) The 20 most recent, with "Show all actions".** Cost: one more control and state; the design shows no such button.
- **(c) Fetch every page from Congress.gov in `lookupBill`.** Cost: function change, more upstream calls per lookup, a Functions redeploy (ask first) — for bills that almost never pass 250 actions.

**D2. Where the date under each stage comes from.**
- **(a) Recommended: code, from the same action rules that set the stage.** Each action is classified once (`actionLevel`); a stage's date is the earliest action that marks that exact stage; Introduced is the earliest dated action. A stage reached without its own action (e.g. a bill reported as an original measure skips referral) shows "Date not in the record", never a borrowed date. The next stage shows "Not yet"; later ones nothing. Cost: Wisconsin's "Committee" date is the referral date, because referral is what marks that stage today.
- **(b) Dates only on Introduced and on the stage reached last (the latest action).** Cost: middle stages show no date, unlike the design.
- **(c) Committee dates from Congress.gov's `/committees` activities.** Cost: new upstream call, function change and redeploy, federal only.

**D3. What Share offers.** The design draws only a "Share" button with `aria-haspopup="menu"`; PRD §UX 3 names the items: "copy context paragraph, copy citation, share card".
- **(a) Recommended: a menu of copy actions, nothing posted anywhere.** "Copy link to this page" (the website address `…/bill/{billId}` and nothing else — this is the PRD's read-only "share card"), "Copy context paragraph" (existing `contextParagraph`, official facts only), and a "Copy citation" section with "APA style", "MLA style", "Chicago style", built by code from the record. Cost: citation formats must be confirmed against each style manual (Task 4 step 1); three more strings to keep right.
- **(b) Link and context paragraph only; citations in a later plan.** Cost: the PRD's Share menu is incomplete.
- **(c) The browser's share sheet (`navigator.share`).** Cost: hands the link to social apps, which the brief rules out; not consistent across desktop browsers. Not recommended.
- Rule for every option: a shared link carries only the bill ID — no query string, no fragment, no article address, no account, no setting. Copying makes no request, so it writes no ledger row.

**D4. Does the extension's bill page get the same tabs?**
- **(a) Recommended: yes.** It already renders the same `BillPage` inside `AppShell` (0C D5); the only extension-specific value is the share link, which must be the website address (`WEB_URL` in `apps/extension/src/firebase.ts`), because a `chrome-extension://` address opens nowhere else. Cost: none beyond that prop.
- **(b) The extension keeps one long page.** Cost: a second layout to build and test; the main copy (decision 003) would match the design less.

**D5. The Overview's other three designed cards** ("Ask about this bill", "What this means for you", "Take action") belong to later phases (GAP-LIST phases 1, 2, 4).
- **(a) Recommended: the two-column layout as designed, with honest cards for "Ask about this bill" and "Take action", and "What this means for you" hidden.** PRD §2 says that card is "Hidden until a profile exists", and no profile store exists yet, so hidden is the designed state, not a cut. Placeholder cards show the design's heading and say what is missing; they carry no source badge, because nothing ran. Cost: two "not built yet" cards a judge can see.
- **(b) Hide all three until built.** Cost: Overview is one column and does not match the design; the nav rule from 0C D2 would be applied unevenly.
- **(c) Static sample cards.** Cost: shows invented facts (rule 4). Not acceptable.

**D6. Party in the sponsor line.** The design shows "Sponsor: Rep. Dana Whitfield · 42 cosponsors · Committee on …" with no party; PRD §2 asks for "party and state"; today's page prints "Rep. X, Democrat, CA-12". Rule 7 forbids party colours, not party words.
- **(a) Recommended: keep party and state as plain text, same position and format for every bill (KEPT).** Cost: one visible difference from the design sample.
- **(b) Follow the design: name only.** Cost: drops an official fact the PRD lists; party returns with the Legislator page.

---

## Design inventory (`BillPage.dc.html`, preview 1360 × 1180)

Shell: as 0C (nav current = **Docket**). "Sample" = from `renderVals()`; must come from the record.

- **Back link** "Back to docket", 13px, link colour. (Keep the 44 px hit area.)
- **Header**: flex-wrap, gap 16px, space-between, top-aligned. Left column `flex: 1 1 420px`, gap 6px:
  - Place line 13px `#475467`: "U.S. House · 119th Congress · Sample data" → `whereLabel(record)` ("U.S. House · 119th Congress", "Wisconsin Assembly · 2025–2026 session"); drop "Sample data".
  - H1 Space Grotesk 32px 600, line-height 1.2: "H.R. 1234 · Insulin Price Cap Act" (sample) → `${displayNumber} · ${shortTitle ?? title}`. KEPT under it when a short title exists: "Official title: {title}" (14px `#475467`).
  - Sponsor line 14px `#344054`: "Sponsor: Rep. Dana Whitfield · 42 cosponsors · Committee on Energy and Commerce" (sample).
  - Buttons, gap 8px, 44px, padding 0 14px, radius 8px, 14px 600: **Share** (white, 1px `#D0D5DD`, `#101828`, opens a menu) then **Official record** (primary `#1F4FD8`, white; the page's one primary; opens the official URL in a new tab).
- **Tab bar** `role="tablist"` `aria-label="Bill sections"`: flex-wrap, gap 4px, bottom border 1px `#D9DDE3`. Tabs in order **Overview**, **Second opinion**, **Lobbying**, **History**; min-height 44px, padding 0 16px, no border except bottom 3px; selected: border `#1F4FD8`, 600, `#163BA6`; others: transparent border, 500, `#344054`; 14px.
- **Overview**:
  - "Where it stands" card (`aria-label="Where it stands"`): white, 1px `#E4E7EC`, radius 12px, padding 20px 24px, gap 14px; H2 15px 600. Grid of 5 equal columns, gap 12px; each: bar 6px radius 3px (`#1F4FD8` done, `#D0D5DD` not), name 14px 600 (`#101828` done, `#475467` not), date 12px `#475467`, explanation 12px line-height 1.45 `#475467`. Sample: Introduced "Mar 4, 2026" / Committee "Nov 19, 2026" / House vote "Not scheduled" / Senate "" / President "".
  - Two columns, flex-wrap gap 20px: left `flex: 2 1 480px` (summary, Ask), right `flex: 1 1 300px` (What this means for you, Take action); cards gap 20px.
  - "Plain-language summary" card (padding 20px 24px, gap 12px): H2 + badge (12px 500, padding 4px 9px, radius 10px; On-device `#0B6B50`/`#E3F4EE`); paragraph 15px line-height 1.6 `#344054` (sample); footer 13px `#475467`: "Written from the official summary. Reading level: Standard. Change".
  - "Ask about this bill" card: badge "Cloud, with your consent" (`#7A3A05`/`#FDF0E1`), hidden label "Your question", input 44px, secondary "Ask", sample answer.
  - "What this means for you" card (padding 20px, gap 10px): On-device badge, sample text, "From a profile stored only on this device. Edit".
  - "Take action" card: "Your representative: Rep. Morgan Ellis (WI-4). Not a cosponsor.", secondary "Draft a message on-device", link "Official contact page" (all sample).
- **Second opinion** (later plan): H2 "Two models read the same official summary"; intro "The on-device model and the cloud model each listed what the bill does. They agree on 2 points and differ on 2."; claim rows with tags "Both agree", "Only cloud", "Only on-device"; footer "Where they differ, check the official text. Only the public summary was sent to the cloud."
- **Lobbying** (later plan): H2 "Who reported lobbying on this bill", badge "Overview written in the cloud", count line, five-column table, footnote ending "Source: LDA.gov. Sample data."
- **History**: "Action history" card (padding 20px 24px, gap 4px; H2 15px 600, margin-bottom 8px); rows flex gap 16px, padding 12px 0, top border `#F0F2F5`, 14px; date column 110px `#475467`; text `#344054`. Sample newest first: "Nov 19, 2026 Ordered reported by the committee, 28 to 21." … "Mar 4, 2026 Introduced in the House." Then a "Related bills" card (gap 10px) with two sample links.
- Only success states are designed. No party appears anywhere; no colour is used for party.

### Contradictions found (design vs rules, PRD or code)

1. "Not scheduled" under the next stage: no source Sidebar reads holds floor schedules, so code cannot know it (rule 4). Shown as "Not yet" (NEW).
2. Place line: today's code appends the stage ("· Reported by committee"); the design does not (the timeline carries it). Design followed.
3. Stage explanation: design's Committee line is past tense ("studied it and voted"); the others and today's code are present tense, the same words for every bill (rule 7). Code kept.
4. Sponsor line has no party in the design (D6); the committee is the official wording ("House Committee on Energy and Commerce").
5. Summary footer promises a reading-level switch and a Settings "Change" link; neither exists (reading level is phase 1, Settings is a 0C placeholder). Footer becomes "Written from the official summary." until then.
6. "Ask about this bill", "What this means for you", "Take action" and the Second opinion and Lobbying tabs show sample facts and AI text (D5; later plans).
7. Second opinion's "Only on-device" tag is blue `#163BA6`/`#E3ECFF`, while `mockups/README.md` gives On-device green. For the later plan to settle.
8. PRD asks for history "in a collapsible list" and the component table says "accordion"; the design puts it on its own tab as a plain list. Design followed.
9. PRD "sponsors and cosponsors … and the committee of referral, each linked": no public member URL is stored (`sponsor.url` is null for Congress.gov) and the Legislator page is phase 4. Text only.

---

## Global Constraints

- CLAUDE.md rules 1–7 and UX rules. No model call added or changed; `packages/ai`, `functions/` and Firestore rules untouched. Rule 4: every date, name and count on the page comes from `BillRecord` through code. Rule 5: no new outbound request (copying is local).
- Copy verbatim from the design unless marked **NEW WORDING FOR THE OWNER TO REVIEW** (NEW below) or **KEPT** (existing, approved).
- Colours: 0C's list plus tab rule `#D9DDE3`. No new text colour, so the 0C contrast test needs no new pair.
- HeroUI as it comes, styled with `className` to the inventory. No clickable `div`s; every control at least 44 px.
- Tabs: `Tabs` with `Tabs.ListContainer` › `Tabs.List aria-label="Bill sections"` › `Tabs.Tab id="overview|opinion|lobbying|history"`, no `Tabs.Indicator`; selected style via `data-[selected=true]:` classes. `Tabs.Panel id="overview" shouldForceMount` (hidden when not selected) so leaving and returning never re-runs the summary model call or writes another ledger row. The tab is not stored in the URL (YAGNI; add a fragment when a link needs to open a tab).
- **Ask before deploying.** Nothing here needs a Functions or rules deploy. Hosting needs one for the website to change; the extension needs a rebuild and reload.

## Review Focus

1. **Tab switching repeats a model call.** Overview → History → Overview must call `summarize` once and write one ledger row. Test in Task 1 (`BillPage.test.tsx`).
2. **Messy action lists.** Congress.gov newest first with same-day duplicates under two codes; Open States oldest first; an action with an empty date. History is newest first, same-day order as the source reports it, duplicates once, empty date shown "Not listed"; stage dates take the earliest action. Tests in Task 1 (`history.test.ts`, both real fixtures).
3. **Skipped stages and endings.** Original-measure bill (committee reached, no referral), Senate-origin bill, vetoed, failed (AB 50, 2026-03-23), `lawNumber` with no law action, session ended. No borrowed dates; "Not yet" never shown after an outcome or an ended session. Tests in Task 1 (`stageDates`) and Task 2 (`Timeline` text).
4. **The shared link leaks nothing.** From the extension it is the website address; it matches `^https?://[^?#]+/bill/[a-z0-9-]+$`; copying sends no request and adds no ledger row; a refused clipboard shows the failure message. Tests in Task 4.
5. **A link opened by someone else, or a bad one, on a phone.** `/bill/us-119-s-999` (not found) and `/bill/wi-2025-ab-404` (lookup error) show their states; at 375 px the header buttons and tabs wrap and stay 44 px, the stage grid becomes one column, history rows do not overflow. Tests in Task 1 (unit) and Tasks 2–3 (phone e2e).

---

## File map and parallel work

| Task | Files it may touch | Runs alongside |
| --- | --- | --- |
| 1. Data, page frame, wiring | `packages/core/src/{stage,history,index}.ts`, `packages/core/test/{stage,history}.test.ts`, `packages/ui/src/bill/{BillPage,header}.ts(x)`, stubs `packages/ui/src/bill/{OverviewTab,HistoryTab,PlannedTab,ShareMenu}.tsx`, `packages/ui/test/{BillPage,billHeader}.test.ts(x)`, `apps/web/src/App.tsx`, `apps/web/test/App.test.tsx`, `apps/web/e2e/fakeServices.ts`, `apps/extension/src/pages/bill.tsx` | nothing (blocks 2–4) |
| 2. Overview tab | `packages/ui/src/bill/{OverviewTab,Timeline,SummaryBlock,PlannedCard}.tsx`, `packages/ui/test/{OverviewTab,Timeline,SummaryBlock}.test.tsx`, `apps/web/e2e/bill-overview.spec.ts`, `docs/qa/2026-11-30/0d-overview-*` | Tasks 3, 4 |
| 3. History and the two later tabs | `packages/ui/src/bill/{HistoryTab,PlannedTab}.tsx`, `packages/ui/test/{HistoryTab,PlannedTab}.test.tsx`, `apps/web/e2e/bill-history.spec.ts`, `apps/web/e2e/bill-planned.spec.ts`, `docs/qa/2026-11-30/0d-history-*`, `0d-planned-*` | Tasks 2, 4 |
| 4. Share menu | `packages/ui/src/bill/ShareMenu.tsx`, `packages/core/src/citation.ts`, `packages/core/test/citation.test.ts`, `packages/ui/test/ShareMenu.test.tsx`, `apps/web/e2e/bill-share.spec.ts`, `docs/qa/2026-11-30/0d-share-*` | Tasks 2, 3 |
| 5. Records and docs | `README.md`, `docs/decisions/NNN-*.md`, `docs/LEARNING-LOG.md`, `.superpowers/sdd/2026-11-29-full-product/GAP-LIST.md`, `.superpowers/sdd/HANDOFF-2026-11-28.md` | nothing (after 2–4) |

Task 1 creates `packages/core/src/citation.ts` (signature only, body throws "not built") and adds `export * from "./citation"` to `packages/core/src/index.ts`, so `index.ts` stays a Task 1 file and Task 4 only fills the body. Each of Tasks 2–4 starts a worktree from Task 1's commit; their file sets are disjoint.

## Not in this plan

Second opinion and Lobbying content, reading-level switch, Ask about this bill, related bills on the bill page (phase 1); What this means for you (phase 2); Take action, linked sponsor and legislator pages (phase 4); vote tallies (PRD "Later"); remove-from-docket on the bill page (0C D6 put it on the docket).

---

### Task 1: Data, page frame, wiring

**Files:** Modify `packages/core/src/stage.ts`, `packages/core/src/index.ts`, `packages/ui/src/bill/BillPage.tsx`, `apps/web/src/App.tsx`, `apps/web/e2e/fakeServices.ts`, `apps/extension/src/pages/bill.tsx`. Create `packages/core/src/history.ts`, `packages/core/src/citation.ts` (stub), `packages/ui/src/bill/header.ts`, stubs `OverviewTab.tsx` (moves today's `Timeline` + `SummaryBlock` render into it unchanged), `HistoryTab.tsx`, `PlannedTab.tsx`, `ShareMenu.tsx` (renders the Share button only). Test `packages/core/test/{stage,history}.test.ts`, `packages/ui/test/{BillPage,billHeader}.test.ts(x)`, `apps/web/test/App.test.tsx`.

**Interfaces (produced, used unchanged by Tasks 2–4):**
- `actionLevel(r: BillRecord, a: BillAction): { level: 0 | 1 | 2 | 3 | 4 | null; outcome: "law" | "vetoed" | "failed" | null }` in `stage.ts`; `stageFromRecord` becomes a fold over it (law beats veto; failure only when no other outcome; `lawNumber` forces `{ reached: 4, outcome: "law" }`). Existing `stage.test.ts` passes unchanged.
- `history.ts`: `interface StageDates { reachedOn: [string | null, string | null, string | null, string | null, string | null]; outcomeOn: string | null }`; `stageDates(r: BillRecord): StageDates`; `interface HistoryRow { date: string; text: string }`; `historyRows(r: BillRecord): HistoryRow[]` (Open States array reversed, Congress.gov as given, then a stable sort by date descending; rows with the same date and text kept once; empty-text actions dropped); `HISTORY_CAP = 250`; `historyMayBeCut(r: BillRecord): boolean` (`source === "congress.gov" && actions.length >= HISTORY_CAP`).
- `citation.ts`: `type CitationStyle = "apa" | "mla" | "chicago"`; `citation(r: BillRecord, style: CitationStyle): string` (stub throws until Task 4).
- `header.ts`: `sponsorLine(r: BillRecord): string` → `Sponsor: ${name}${party/state as today (KEPT, D6a)}` + ` · ${n} cosponsor(s)` (Wisconsin "other author(s)", KEPT) + ` · ${referralCommittee(r.actions)}` when not null; no sponsor → "Sponsor: Not listed in the official record" (KEPT).
- `BillPageProps` gains `shareHref: string` (the website address of this page). Stubs' final props: `OverviewTab({ record, stage, summarize, cloud })`, `HistoryTab({ record })`, `PlannedTab({ tab: "opinion" | "lobbying"; record })`, `ShareMenu({ record, stage, shareHref })`.

Page states (whole page; tabs appear only on success):
- Loading: KEPT "Fetching the official record…" with skeletons shaped as header (32 px title bar), tab bar (44 px) and the stage card (140 px); `aria-busy="true"`.
- Not found (`code === "functions/not-found"`): H2 "No official record matches this bill" / "Check the bill number. Nothing about what you were reading was sent." / link "Back to docket" (NEW).
- Error: KEPT "Could not reach the official record" / "Nothing about what you were reading was sent. Check your connection and try again." / Retry.
- Success: header, tabs, the four panels, then the KEPT page footnote "Facts on this page come from Congress.gov | Open States, which gathers the Wisconsin Legislature's records. Check the official text."

Wiring: website passes `shareHref={`${location.origin}/bill/${route.billId}`}`; extension passes `${WEB_URL}/bill/${billId}` (D4a). `fakeServices.ts`: H.R. 1234 gets sponsor `{ name: "Rep. Dana Whitfield", party: null, state: null, district: null, url: null }`, `cosponsorCount: 42`, a summary text, and actions (oldest first, keeping today's first and last so the docket specs hold) `2026-03-04 "Introduced in House"`, `2026-03-06 "Referred to the House Committee on Energy and Commerce."`, `2026-09-30 "Subcommittee Hearings Held."`, `2026-11-19 "Reported by the Committee on Energy and Commerce"`.

- [ ] **Step 1: Write the failing tests.** `history.test.ts`: on the `congress-hr1` fixtures `stageDates` → `reachedOn` `["2025-05-20", "2025-05-20", "2025-05-22", "2025-07-01", "2025-07-04"]`, `outcomeOn` `"2025-07-04"`; on `openstates-wi-2025-ab50` → `["2025-02-18", "2025-02-18", null, null, null]`, `outcomeOn` `"2026-03-23"`; a hand-built federal bill with only "reported an original measure" (code `1010`) and a House passage → `reachedOn[1]` from the 1010 action; one with `lawNumber` and no law action → `reachedOn[4] === null`. `historyRows(hr1)` has 55 rows (59 minus 4 duplicates), first row 2025-07-04, dates never ascending; `historyRows(ab50)` first row 2026-03-23 and same-day rows in reverse `order`; an action with `date: ""` sorts last. `historyMayBeCut` true only for a Congress.gov record with 250 actions. `billHeader.test.ts`: `sponsorLine` for the fake H.R. 1234 → "Sponsor: Rep. Dana Whitfield · 42 cosponsors · House Committee on Energy and Commerce"; a sponsor with party and state keeps today's format; Wisconsin "3 other authors"; no referral → no third part. `BillPage.test.tsx`: success shows H1, place line without stage, `tablist` named "Bill sections" with four tabs in order, Overview selected; buttons "Share" and link "Official record" (`target="_blank"`); clicking History shows its panel; Overview → History → Overview calls `summarize` once (Review Focus 1); not-found and error states with their copy, Retry calls `lookupBill` again. `App.test.tsx`: `/bill/:id` passes a `shareHref` ending `/bill/{id}`.
- [ ] **Step 2: Run** `npx vitest run packages/core/test packages/ui/test apps/web/test` — Expected: the new tests FAIL; `stage.test.ts` still PASSES.
- [ ] **Step 3: Implement** the interfaces, page states and wiring above.
- [ ] **Step 4: Run** `pnpm test && pnpm typecheck && pnpm -r build && pnpm test:e2e` — Expected: all pass (docket, ledger, shell and landing specs unchanged).
- [ ] **Step 5: Commit** `feat(bill): stage dates and action history from the record, tabbed page frame, share link wiring`

### Task 2: Overview tab

**Files:** Modify `OverviewTab.tsx`, `Timeline.tsx`, `SummaryBlock.tsx`; create `PlannedCard.tsx`; tests `OverviewTab.test.tsx`, `Timeline.test.tsx`, `SummaryBlock.test.tsx` (update), `apps/web/e2e/bill-overview.spec.ts`.

**Interfaces:** consumes `stageDates`, `longDate`, `stageNames`. Produces `stageDateText(i: number, stage: StageResult, dates: StageDates, sessionEnded: boolean): string` (exported from `Timeline.tsx` for tests) and `PlannedCard({ title, children })`.

Content:
- Timeline: the design's card; each stage shows name, then date line: reached with date → `longDate` ("Mar 4, 2026"); reached without one → "Date not in the record" (NEW); first unreached stage, no outcome, session not ended → "Not yet" (NEW); otherwise empty (line keeps its 18 px height). Explanations KEPT. Outcome line KEPT words plus date: "Became law, Jul 4, 2025", "Vetoed, …", "Did not pass, Mar 23, 2026", "Session ended" as today. KEPT latest-action line with its "Official record" link at the card's foot. Grid: 5 columns from `sm`, one column below.
- Two-column row as designed. Left: `SummaryBlock` (states KEPT: "Writing a plain-language summary…", consent card, "This bill's official summary is too long to summarize on your device.", "No official summary is available yet.", "The cloud summary is not available right now. The official summary is linked below."); footer on success "Written from the official summary." with "official summary" as the link (design words, minus contradiction 5); other states keep "Read the official summary". Below it `PlannedCard` "Ask about this bill": "Not built yet. You will be able to ask one question about this bill's official text. Sidebar will show exactly what it would send to the cloud and ask first." (NEW). Right: `PlannedCard` "Take action": "Not built yet. It will show who represents you and link their official contact pages." (NEW). "What this means for you" not rendered (D5a). No badge on placeholder cards.

Four states: loading/error are the page's (Task 1) plus the summary's own KEPT states; empty = a record with no actions: Introduced is always reached (`reached` starts at 0), so it shows "Date not in the record" and Committee shows "Not yet"; latest action "Not listed in the official record" (KEPT); success as designed.

- [ ] **Step 1: Failing tests.** `Timeline.test.tsx`: fake H.R. 1234 → dates "Mar 4, 2026", "Nov 19, 2026", "Not yet", "", ""; AB 50 fixture → outcome "Did not pass, Mar 23, 2026" and no "Not yet"; session-ended bill → no "Not yet"; bars carry the KEPT "(done)"/"(not yet)" screen-reader text. `OverviewTab.test.tsx`: two placeholder cards with headings and copy, no "What this means for you", no badge in them; summary footer text on success. `SummaryBlock.test.tsx`: footer change.
- [ ] **Step 2: Run** `npx vitest run packages/ui/test/Timeline.test.tsx packages/ui/test/OverviewTab.test.tsx packages/ui/test/SummaryBlock.test.tsx` — Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** `pnpm test && pnpm typecheck && pnpm -r build` — Expected: PASS.
- [ ] **Step 5: `e2e/bill-overview.spec.ts`** (desktop and phone): `/bill/us-119-hr-1234` shows the header line "Sponsor: Rep. Dana Whitfield · 42 cosponsors · House Committee on Energy and Commerce", the five stage dates, the summary badge "On-device", both placeholder cards; keyboard: Tab from "Back to docket" reaches Share, Official record, then the selected tab; ArrowRight moves selection to Second opinion; at 375 px stage names stack and `scrollWidth <= 375`. Run `pnpm test:e2e bill-overview` — Expected: PASS.
- [ ] **Step 6: Against the design.** Playwright screenshot at 1360 × 1180 (`page.setViewportSize`) → `docs/qa/2026-11-30/0d-overview-desktop.png`, phone → `0d-overview-phone.png`, `/bill/wi-2025-ab-404` → `0d-page-error.png`, `/bill/us-119-s-999` → `0d-page-notfound.png`. Open the rendered designs (URL in `mockups/README.md`) with ego-browser, BillPage board at 1360 × 1180, Overview tab; compare region by region (shell, back link, header, tab bar, stage card, summary, right column) and measure with `getComputedStyle`: H1 32px Space Grotesk 600; place line 13px `rgb(71, 84, 103)`; buttons 44 px; tab min-height 44px, padding 0 16px, selected bottom border 3px `rgb(31, 79, 216)` and colour `rgb(22, 59, 166)`; tab-list bottom border `rgb(217, 221, 227)`; card padding 20px 24px, radius 12px; stage bar 6px; stage date 12px. Mismatch rule as 0C Task 2. Expected differences only: NEW/KEPT wording, contradictions 1–6, placeholder cards.
- [ ] **Step 7: Commit** `feat(bill): Overview tab with dated stages, summary footer and honest placeholders`

### Task 3: History and the two later tabs

**Files:** Modify `HistoryTab.tsx`, `PlannedTab.tsx`; tests `HistoryTab.test.tsx`, `PlannedTab.test.tsx`, `apps/web/e2e/bill-history.spec.ts`, `bill-planned.spec.ts`.

Content:
- History: the design's "Action history" card; an `<ol aria-label="Action history">`, each `<li>` a row with `<time dateTime={date}>` in the 110 px column showing `longDate` (KEPT "Not listed" for an empty date) and the official text, verbatim. When `historyMayBeCut`: a 13px line under the H2, "Showing the 250 most recent actions. The official record has the full list." with "official record" linked (NEW). Below it a "Related bills" card: "Related bills on this page are not built yet. The Sidebar panel finds related bills for the story you are reading." (NEW).
- Four states: loading/error are the page's; empty: "The official record lists no actions for this bill yet." (NEW); success the list.
- Second opinion panel: the design's H2 "Two models read the same official summary", then "This tab is not built yet. It will compare what the on-device model and the cloud model each say the official summary does, and ask before anything is sent to the cloud." and the "Official record" link (NEW).
- Lobbying panel: H2 "Who reported lobbying on this bill", then for federal bills "This tab is not built yet. It will list organizations whose federal lobbying reports at LDA.gov name this bill. Filings show who reported lobbying; they do not show a position or any effect on votes." and for Wisconsin bills "This tab is not built yet. Federal lobbying reports at LDA.gov cover bills in Congress; Wisconsin lobbying records are not part of Sidebar yet." (NEW). No badge, no table, no sample numbers.

- [ ] **Step 1: Failing tests.** `HistoryTab.test.tsx`: hr1 fixture record → 55 list items, first "Jul 4, 2025" with "Became Public Law No: 119-21." exactly once, each `time` has `dateTime`; a record with 250 actions shows the cap line and link; no actions → empty copy; "Related bills" placeholder present. `PlannedTab.test.tsx`: each tab's heading and copy; Wisconsin lobbying wording for a `wi` record; no element with a badge class or a number.
- [ ] **Step 2: Run** `npx vitest run packages/ui/test/HistoryTab.test.tsx packages/ui/test/PlannedTab.test.tsx` — Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** `pnpm test && pnpm typecheck && pnpm -r build` — Expected: PASS.
- [ ] **Step 5: e2e** (desktop and phone). `bill-history.spec.ts`: open `/bill/us-119-hr-1234`, click History → four rows newest first ("Nov 19, 2026" first, "Mar 4, 2026" last); keyboard: from the Overview tab, End key selects History; 375 px no overflow. `bill-planned.spec.ts`: Second opinion and Lobbying each show their heading and "not built yet"; AB 50 shows the Wisconsin wording. Run `pnpm test:e2e bill-history bill-planned` — Expected: PASS.
- [ ] **Step 6: Against the design.** Screenshots `0d-history-desktop.png`, `0d-history-phone.png`, `0d-planned-opinion.png`, `0d-planned-lobbying.png` at 1360 × 1180; compare with the design's History, Second opinion and Lobbying tabs (click each tab on the rendered board); measure row padding 12px 0, date column 110 px, row top border `rgb(240, 242, 245)`, 14px text. Expected differences only: real rows, NEW placeholder wording, Related bills placeholder.
- [ ] **Step 7: Commit** `feat(bill): History tab from the official record; Second opinion and Lobbying say they are not built yet`

### Task 4: Share menu

**Files:** Modify `ShareMenu.tsx`, `packages/core/src/citation.ts`; tests `packages/core/test/citation.test.ts`, `packages/ui/test/ShareMenu.test.tsx`, `apps/web/e2e/bill-share.spec.ts`. (D3b: Task 1 creates no `citation.ts` and this task builds no citation section.)

Menu (`Dropdown` › `Dropdown.Trigger` styled as the design's Share button › `Dropdown.Popover` › `Dropdown.Menu aria-label="Share this bill"`): items "Copy link to this page", "Copy context paragraph", then `Dropdown.Section` titled "Copy citation" with "APA style", "MLA style", "Chicago style" (NEW). `onAction` writes with `navigator.clipboard.writeText`: link → `shareHref`; context → `contextParagraph(record, stage)`; citation → `citation(record, style)`. One `role="status"` line under the header buttons: "Link copied. It holds only the bill number." / "Copied. It has only facts from the official record." (KEPT from the panel card) / "Citation copied. Check it against your style guide." / failure or no Clipboard API "Could not copy. Try again." (KEPT). States: no loading (copy is instant); error = the failure line; empty n/a; success = the line.

- [ ] **Step 1: Confirm the formats, then write failing tests.** Read the official or standard guidance for citing an unenacted federal bill and a state bill in APA 7 (legal references, Bluebook form), MLA 9 (government publications) and Chicago 17 (legislative materials); put the source URL in a comment above each expectation. Inputs are only record facts: title (`shortTitle ?? title`), `displayNumber`, `congressOrSession`, origin chamber, year of `stageDates(r).reachedOn[0]`, `officialUrl`. Where a manual gives no rule for a state bill, the test expects the closest stated pattern and the commit says so. `citation.test.ts`: exact strings for the fake H.R. 1234 and the AB 50 fixture in all three styles; no AI text, no article text (assert the summary text is absent). `ShareMenu.test.tsx`: menu opens with Enter, lists five items in order, Escape closes and returns focus to Share; each item writes the expected text to a mocked clipboard and shows its status line; a rejecting `writeText` and an absent `navigator.clipboard` show the failure line; the link written matches `^https?://[^?#]+/bill/[a-z0-9-]+$`; no `fetch` and no ledger `append` happen (spies).
- [ ] **Step 2: Run** `npx vitest run packages/core/test/citation.test.ts packages/ui/test/ShareMenu.test.tsx` — Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** `pnpm test && pnpm typecheck && pnpm -r build` — Expected: PASS.
- [ ] **Step 5: `e2e/bill-share.spec.ts`** (desktop and phone): grant clipboard permissions (check the Playwright docs for `context.grantPermissions(["clipboard-read", "clipboard-write"])` first), open the menu, copy the link → `navigator.clipboard.readText()` equals `http://localhost:4173/bill/us-119-hr-1234`; copy the context paragraph → contains "Official record:"; the page's request log gains nothing to Firebase. Run `pnpm test:e2e bill-share` — Expected: PASS.
- [ ] **Step 6: Screenshot** the open menu → `docs/qa/2026-11-30/0d-share-menu.png`; check trigger 44 px and the design's Share button colours (the menu itself is not designed).
- [ ] **Step 7: Commit** `feat(bill): Share menu copies a bare link, the context paragraph or a citation`

### Task 5: Records and docs

**Files:** `README.md`, `docs/decisions/NNN-*.md` (next free numbers when written — check `ls docs/decisions`; other plans may claim numbers today), `docs/LEARNING-LOG.md`, GAP-LIST, handoff.

- [ ] **Step 1: Decision records** in the owner's format (**Decision**; **Why this came up**; **Options** with real costs, from D1–D6; **What we chose and why**, naming who made the call — Tarik for D1–D6; **What we gave up**; **How we'll know if this was right**, checkable, e.g. D2: "for ten saved bills, every stage date on the page matches the date of an action on the official record"; **What actually happened** left blank). One per decision the owner actually made: `bill-history-shows-every-stored-action`, `stage-dates-from-official-actions`, `share-copies-a-bare-link`, `one-bill-page-in-both-places`, `unbuilt-bill-page-parts-say-so`, `sponsor-party-as-plain-text`. Jargon defined on first use (e.g. "a fixture (a saved copy of a real API answer used in tests)").
- [ ] **Step 2: README.** "Setup for judges": the bill page's tabs and which say they are not built yet; Share copies text only. "Privacy design": a shared link holds only the bill number; copying sends nothing. "Where Firebase AI Logic runs": unchanged (say so in the commit message, not the README).
- [ ] **Step 3: Learning log** entry dated 2026-11-30: expected — full action history would need a new lookup and a redeploy; happened — the stored record already held every Wisconsin action and up to 250 federal ones, because the lookup already asked for 250; now believe — read what the stored record carries before planning a backend change. "In my words:" left blank.
- [ ] **Step 4: Gap list and handoff:** mark the phase-0 bill page items done, list every remaining difference from the design with screenshot paths, and list what phases 1, 2 and 4 must fill (the placeholder cards and tabs).
- [ ] **Step 5: Run** `pnpm test && pnpm typecheck && pnpm -r build && pnpm test:e2e` — Expected: all pass.
- [ ] **Step 6: Commit** `docs: plan 0D decisions, README, learning log and gap list`
- [ ] **Step 7: Ask the owner** before `firebase deploy --only hosting:web`. After a go-ahead, repeat the Task 2 and Task 3 design comparisons on `https://sidebar-law.web.app/bill/us-119-hr-1` and in the rebuilt, reloaded extension, and record the results in the handoff.
