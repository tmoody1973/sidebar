# Full Product 4: Legislator Record, Legislator Links and Take Action — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A legislator record page that matches `mockups/Legislator.dc.html` in layout, copy and states, for every member of Congress and every Wisconsin legislator, built only from official records counted by code; the "Take action" card on the bill page (`BillPage.dc.html`) with the reader's own legislators, official contact links and an on-device draft; every legislator name the designs show links to its record. It stays "a record, not a score" (CLAUDE.md rule 7).

**Architecture:** Counts are computed nightly on the server, never per reader. Federal: the nightly job already downloads every 119th-Congress BILLSTATUS file from GovInfo (`functions/src/index/build.ts`, no key); a second parser reads sponsor, cosponsors (with party and withdrawal date), actions (with codes), origin chamber and policy area from the same bytes, and code aggregates per member. Member party, state, district and committees come from the House Clerk's `MemberData.xml` and the Senate's `cvc_member_data.xml` (official, no key). Wisconsin: a nightly Open States run (key in Functions). Results go to server-only Firestore collections; one callable assembles a record for the page. The reader's districts are matched to legislators on the device. Private parts ("Your issues in this record", the draft) use the private door (`packages/ai/src/private.ts`, ONLY_ON_DEVICE); code writes every number and sentence.

**Tech Stack:** firebase-functions 7.4.0 (`onCall`, `onSchedule`), firebase-admin 14.5.1, React 19, `@heroui/react` 3.2.8 (Card, Chip, Table, Skeleton, Alert, Button, Link, Modal, TextArea, Label, Description — all present in `node_modules/@heroui/react/dist/components`), Tailwind 4, Vitest 5.1.2, `@firebase/rules-unit-testing` 6.0.0, `@playwright/test` (pinned by plan 0C). No new dependency.

**Spec:** `mockups/Legislator.dc.html` (every line), `mockups/BillPage.dc.html` lines 91–94 (Take action), `mockups/Settings.dc.html` line 91 (Location row), `mockups/Main.dc.html` lines 34, 64 (sponsor name), `mockups/README.md`; `CLAUDE.md` rules 2, 4, 5, 6, 7; `docs/PRD.md` §Legislator record (483–526), §7 Take action (338–347), staffer member lens (113), Who's who (91, 258), data sources (625–648), settings (541, 551); `.superpowers/sdd/2026-11-29-full-product/{GAP-LIST,audit-C-unbuilt-web,audit-D-prd-features}.md`; decisions 004, 007, 009, 018.

**Docs checked (2026-11-30):**
- Congress.gov member endpoints: `LibraryOfCongress/api.congress.gov` `Documentation/MemberEndpoint.md` (via `gh api`; WebFetch got 503), then real requests with the public `DEMO_KEY`: `/v3/member/M001160` returns `partyHistory[].partyName`, `officialWebsiteUrl`, `addressInformation.phoneNumber`, `district`, `state`, `terms`, `sponsoredLegislation.count` (all congresses: 293) — and **no committees field**. `/member/{id}/sponsored-legislation` items carry `congress, type, number, title, introducedDate, latestAction, policyArea` but **no stage**, and span all congresses (paged, newest first). `/member/congress/119/WI/4?currentMember=true` returns the district's member. The existing call in `searchRelated.ts:90` uses `sponsored-legislation?limit=250` and filters by congress.
- GovInfo BILLSTATUS (real file `BILLSTATUS-119hr1234.xml`): `<sponsors><item><bioguideId>B000740…<party>R`, `<cosponsors><item>…<party>`, `<sponsorshipDate>`, `<isOriginalCosponsor>` (and `<sponsorshipWithdrawnDate>` per the GovInfo schema; not in this file), `<actions><item><actionCode>` (8000 = passed House), `<originChamber>`, `<policyArea><name>`. The repo's fixture `BILLSTATUS-119hr6644.xml` is trimmed (no actions or cosponsors), so Task 1 adds full files.
- House Clerk `https://clerk.house.gov/xml/lists/MemberData.xml` (fetched): per member `statedistrict`, `bioguideID`, `party`, `caucus`, `phone`, `committee-assignments/committee@comcode` (names in the file's `<committees>` list; also `rank`, which is never shown). Senate `https://www.senate.gov/legislative/LIS_MEMBER/cvc_member_data.xml` (fetched): `bioguideId`, `party`, `state`, `committees/committee` with names (also `stateRank`, never shown).
- Open States v3 (`https://v3.openstates.org/openapi.json`): `/people` (`jurisdiction, name, id, org_classification, district, include, page, per_page`), `/people.geo` (`lat, lng` required; state legislators and members of Congress), `/bills` (`sponsor` = name or person ID, `include` ∈ sponsorships, actions, …), `/committees` (`jurisdiction, chamber, include=memberships`; "experimental"). `Person`: `id, name, party, current_role{title, org_classification, district}, email, openstates_url, offices{voice, address}, links`; `BillSponsorship.person` has `party`. `per_page` defaults to 10; maximum and rate limit not published (no key here to test).
- Context7 `/firebase/firebase-functions` (7.4.0 not indexed; current served): `onSchedule({ schedule, timeZone, retryCount, timeoutSeconds, memory, secrets })`; current docs say scheduled functions allow 1,800 s, but the installed 7.4.0 `options.d.ts` comment says 540 s — this plan uses 540 (as `buildBillIndex` does). `onCall` as in `functions/src/index.ts`.

---


> **Owner approval (2026-11-30, 11:03 CST, Tarik, AskUserQuestion):** every routine decision in this plan takes its RECOMMENDED option. Cross-plan rulings: topic watches are stored in the reader's account as the opt-in, checked nightly on the server (3a W1); the "Moved" and "Hearing" tags are GREY with the word, because amber is reserved for cloud sends (overrides the designs; 3a W6 and 5 D5). Build now (before the ~3:15 PM CST freeze): 0D bill page, 2a settings + onboarding, 0E highlights; the rest after submission.
> **D1/D2 approved (2026-11-30, 11:38 CST, Tarik):** stage tiles KEEP the chamber median, with no above/below wording, no differences, no colour, no sorting, and a test that fails on banned ranking words; the cross-party card DROPS its median and keeps the count only. Build on branches; nothing is pushed or deployed until judging ends.

## Decisions needed from the owner (recommendation first; tasks are written for it)

**D1. Chamber medians beside the stage counts** ("Chamber median: 7" on each tile; "The chamber median is 9 bills introduced"). A median compares one legislator with the chamber, which can read as a grade.
- **(a) Recommended: keep, as designed, with guards.** Median over *every* current member of the chamber, including those with zero bills (House: 441 incl. delegates). Shown only as "Chamber median: N" (one decimal only for a .5). Code never computes or shows a difference, "above/below", percentile, arrow, colour, highlight or sort; a unit test fails on such words. The majority line and fixed note stay beside it. Cost: a reader can still compare two numbers in their head.
- (b) Drop all medians; keep counts, majority line and note. Cost: departs from the design and PRD:497.
- (c) Replace with chamber totals ("House members introduced 6,412 bills"). Cost: new wording and layout.

**D2. "Chamber median: 3 of 9" on the cross-party cosponsor card.**
- **(a) Recommended: keep the count ("5 of 12 bills have at least one cosponsor from a different party"), drop this median.** A median of a fraction is two separate medians that describe no real member; cross-party share is exactly what outside scorecards grade legislators on; and majority-party bills attract more cross-party cosponsors, so the comparison tilts by party (the PRD's own reason for "a record, not a score").
- (b) Keep as designed. (c) Drop the whole card (PRD:496 lists it; not recommended).

**D3. "Who's who" card and the PRD's legislator line.** No mockup shows a Who's who card or the line "Sponsor of 4 bills this session; 1 has passed the House." (PRD:524).
- **(a) Recommended: no new card.** Every legislator name the designs show becomes a link to the record: sponsor in the bill page header and the panel card's Sponsor cell, and the representative in Take action. The line waits for a design.
- (b) Build a Who's who panel card from the PRD text (new layout for owner review; names matched on device per decision 009).

**D4. How the reader's legislators are found.** The design shows only "Location … Wisconsin, WI-4. [Change]" (Settings, plan 2a).
- **(a) Recommended: the reader picks state and districts (congressional, Assembly, state Senate) in plan 2a's Change dialog; matching to legislators runs on the device** against a public directory fetched by place ("Wisconsin"), so nothing about the reader is sent.
- (b) Also offer "Use my location": browser coordinates → a `findDistricts` callable → Open States `/people.geo`. Coordinates leave the device; asked every time; ledger row "Coordinates sent to Open States: 43.0389, -87.9065". Cost: a new consent prompt and a sent location.
- (c) Address → Census geocoder. Cost: an address leaves the device.
Where location is stored (device only, recommended, vs the PRD's account sync, PRD:551) is plan 2a's decision; this plan only reads it.

**D5. Wording corrections for accuracy (NEW WORDING).** (i) "Signed into law" → **"Became law"**, as every bill page already says (`labels.ts:18`; also true for laws enacted over a veto). (ii) "Still in committee" also covers bills reported out but never voted on → **"Has not passed a chamber"**. (iii) A Congress has two sessions → federal **"Bills introduced in the 119th Congress: 12"**; Wisconsin keeps "this session". (iv) The official data has the member's website, not a contact page → **"Official website"** link plus the office phone as text. Recommended: all four. Alternative: verbatim design copy.

**D6. Wisconsin committees.** Open States `/committees` is "experimental" and unverified for Wisconsin. **Recommended:** use it when it returns Wisconsin memberships; otherwise every Wisconsin record says "Committees: not listed in the official data" (same field, same place). Alternative: parse the Legislature's committee pages (structure can change without notice, PRD:629).

---

## Design inventory

### Legislator.dc.html (1360 × 1320; shared shell from plan 0C, nav current = **Docket**)
- Back link 13px: "Back to H.R. 1234" (real: "Back to {number}" when opened from a bill, else "Back to docket").
- Header: caption 13px `#475467` "Legislator record · 119th Congress · Sample data" (real: "Legislator record · 119th Congress" / "· Wisconsin 2025 session", then "· Counts as of Nov 30, 2026" — NEW); H1 Space Grotesk 32px 600 "Rep. Morgan Ellis"; line 14px `#344054` "U.S. House · Wisconsin, 4th District · Party: Democratic · Committees: Energy and Commerce; Veterans' Affairs"; primary button (44px, `#1F4FD8`) "Official page".
- Notice box (white, border `#E4E7EC`, radius 10, 13px): "Counts describe activity, not quality. Bills from the majority party advance more often. Sidebar does not score or rank legislators." (verbatim, fixed).
- Card "Your issues in this record" + On-device badge (`#0B6B50`/`#E3F4EE`): "Of the 12 bills this representative introduced, 3 touch issues you follow: insulin prices (2 bills) and rent increases (1 bill)." Footnote 12px: "Compared on this device with your private interest profile. Nothing about your interests was sent. Manage profile".
- Card H2 15px "Bills introduced this session: 12", right "Where each one stands now"; grid `repeat(auto-fit, minmax(150px,1fr))` of tiles (number 30px Space Grotesk; label 14px 500; "Chamber median: N" 12px). Sample: 8/7 Still in committee, 2/1 Passed the House, 1/0 Passed both chambers, 1/0 Signed into law. Context line 13px: "Context: this legislator's party does **not** hold the majority in the House this session. The chamber median is 9 bills introduced."
- Two cards side by side (`flex 1 1 280px`): "Topics of these bills" rows name/count (Health 4, Housing 3, Veterans 3, Education 2); "Cosponsors from another party" 30px "5 of 12", text "bills have at least one cosponsor from a different party. Chamber median: 3 of 9."
- Card "The bills": whole-row links, grid `110px minmax(220px,2fr) minmax(160px,1.2fr) 110px`, min-width 680, scrolls; sample five rows (H.R. 2210 School Meals Expansion Act · Still in committee · Sep 14, 2026; H.R. 1875 … Signed into law · Aug 2, 2026; H.R. 1490 … Passed the House · Jun 18, 2026; H.R. 987 … Feb 11, 2026; H.R. 640 … Passed both chambers · Jan 29, 2026); link "See all 12 on Congress.gov".
- Only success is designed. No photo, no vote record, no rank — none added.

### Take action (BillPage.dc.html right column) and Location (Settings.dc.html)
- H2 "Take action"; "Your representative: **Rep. Morgan Ellis** (WI-4). Not a cosponsor." (name links to the record); secondary button "Draft a message on-device"; link "Official contact page" (D5 iv). Settings row: "Location — Used to show your legislators. Wisconsin, WI-4. [Change]" (plan 2a).
- NEW rule (in the same layout): the lines name the reader's legislators in the bill's chamber of origin — House/Assembly bill: one line; Senate bill: one line per senator. Status words: "Sponsor." / "Cosponsor." / "Not a cosponsor." (federal) or "Other author." (Wisconsin, matching the bill page's wording).

## Every field: official source and refresh

| Field | Federal source | Wisconsin source | Refresh |
| --- | --- | --- | --- |
| Name, chamber, state, district, party (word) | Clerk `MemberData.xml` / Senate `cvc_member_data.xml` | Open States `/people?jurisdiction=wi` | Nightly |
| Committees | Same two XML files (names, never `rank`) | Open States `/committees` (D6) | Nightly |
| Official page, phone | Congress.gov `/member/{id}` `officialWebsiteUrl`, `addressInformation.phoneNumber` | Open States `links`, `offices.voice`, `email` | On demand, cached 7 days |
| Bills introduced, stage, topic, latest action, cross-party | GovInfo BILLSTATUS (types hr, s, hjres, sjres as the index); stage by `stageFromRecord` | Open States `/bills?sponsor=…&include=sponsorships,actions` (AB, SB); topic from the nightly Wisconsin index subjects | Nightly |
| Cosponsored bill IDs (for "Cosponsor.") | BILLSTATUS `<cosponsors>`, withdrawn excluded | Bill sponsorships | Nightly |
| Majority, medians | Computed by code from the above (majority by `caucus` count of voting members; none over half → NEW "No party holds more than half the seats in the {chamber} this session.") | Same from `/people` party counts | Nightly |
| "See all on Congress.gov" | `https://www.congress.gov/member/{slug}/{bioguide}` — slug rule unverified; Task 1 confirms with a request | Legislature page from Open States `links` | Nightly |

## Neutrality analysis (rule 7)

| Element | Could read as | Treatment |
| --- | --- | --- |
| Party | Team colour | Word only ("Party: Democratic"); no colour, no letter-only form |
| Stage counts | Productivity score | Plain counts and verbs; same four tiles for everyone, zeros shown; notice box fixed |
| Tile medians, introduced median | Above/below average grade | D1: shown bare; no difference, percentile, arrow, colour, emphasis or sort; banned-word test |
| Majority line | Excuse or blame | Same sentence for everyone; "does"/"does **not**" both bold; "No party…" variant |
| Cross-party count | Bipartisanship rating | Count kept; median dropped (D2) |
| Topics | Agenda judgment | Official policy-area names verbatim, ordered by count then name |
| Bills table | Highlighting wins | Ordered by latest action date, never by stage |
| "Your issues in this record" | "Agrees with you" | Code-written count of topic overlap only; never "supports", "agrees", "votes" |
| "Not a cosponsor." | Accusation | Same three status words for every legislator and bill |
| Absent on purpose | — | No legislator list, search, sort, side-by-side, photo, committee rank, senior/junior, vote record |

## Four states (NEW WORDING FOR THE OWNER TO REVIEW, except where marked verbatim)
- **Record page.** Loading: skeleton of header, notice and tiles + "Loading this legislator's official record…". Not found: H1 "Legislator not found", "Sidebar could not find this legislator in the official records." + "Back to docket". Error: "Could not reach the official records. Check your connection and try again." + **Retry** (the page's one primary). Empty (no bills): every section still renders: tiles 0, "No bills introduced yet in the 119th Congress.", topics "No topics yet.", cross-party "No bills to count yet.", table "No bills yet." Stale (record older than 48 h): caption ends "Counts as of {date}. Today's update has not run yet."
- **Your issues card.** Hidden when the interest profile is off or empty (PRD:505). Loading: "Comparing on this device…". Model not ready: "Turn on the on-device model in Settings to compare this record with your interests. Nothing is sent." No overlap: "None of the 12 bills touch issues you follow."
- **Take action.** No location: "Set your state and district to see your legislators here. Sidebar keeps them on this device." + link "Set location". Loading: skeleton + "Finding your legislators…". Error: "Could not load your legislators." + Retry. Wrong jurisdiction (federal bill, location outside the directory): "Your legislators for this bill are not in Sidebar's records yet."
- **Draft dialog** (Modal, title "Draft a message on-device"): TextArea label "What do you want to say? Use your own words.", description "Stays on this device. Sidebar shapes your words into a short note; you copy it and send it yourself."; button "Write draft"; loading "Writing on this device…"; success shows the draft + **Copy draft** + note "Check the draft before you send it."; model not ready: "The on-device model is not ready, so Sidebar cannot write a draft. Nothing was sent."; guard failure: "Sidebar could not write a draft that keeps to your words. Try again or write it yourself."

## Caching, cost and limits
- Federal counts: **zero extra API calls** (same nightly zip bytes) + 2 XML files; ~540 `legislators/us-*` writes and 2 context docs per night. Wisconsin: `/people` (2 chambers, paged) + `/bills` paged with `include=sponsorships,actions`, sequential, 1 s apart, 480 s budget; an incomplete run writes nothing and keeps yesterday's docs (all-or-nothing per jurisdiction). Profile detail: 1 request per member per 7 days, shared by all readers.
- `getLegislator`: 60 calls/hour/account (new limiter) + the shared `perInstance`; reads Firestore, fetches only a missing/old profile. `legislatorDirectory`: 20 calls/day/account; the client keeps it 24 h in `localStorage`. No per-reader upstream fan-out anywhere.
- Collections (server-only: no rule matches, the existing catch-all denies clients): `legislators/{id}` (`us-B000740`, `wi-{uuid}`), `legislatorContext/{place}-{chamber}`, `legislatorDirectory/{place}` (`us`, `wi`).

## Global constraints
- Rule 1/2: two new private-door asks only (`matchIssueTitles`, `draftMessage`), ONLY_ON_DEVICE, no cloud fallback; rule 4: the model returns bill IDs or rewritten text only, code counts and writes every sentence; any number in a draft not in the reader's words or the bill number fails the guard. Rule 5 ledger rows: "Fetch legislator record" (lookup, sent "Member ID B000740"), "Fetch list of legislators" (lookup, sent "Place: Wisconsin. Nothing about you."), "Compare record with your interests" and "Draft a message" (on-device, door private, sent "Nothing. Stayed on this device."). Rule 6: keys only via `defineSecret`. Copy verbatim unless marked NEW. Colours, 44 px controls, 4.5:1 contrast and HeroUI-only controls as plan 0C. **Ask before deploying** Functions, Hosting or rules; nothing here deploys.

## Review Focus
1. **Withdrawn and party-switching cosponsors**: a withdrawn cosponsor never counts; party is the cosponsor's party *on the bill file*; an Independent sponsor's "another party" is any D or R. Test in Task 1.
2. **Even-sized chambers and zero-bill members**: median of `[0,0,1,5]` is 0.5 shown "0.5"; members with no bills are in the median; delegates count for medians but not majority. Test in Task 1.
3. **IDs from the URL**: `/legislator/US-b000740`, `/legislator/us-B00074`, `wi-not-a-uuid`, `../x` → not found, never a callable call; the callable rejects the same with `invalid-argument`. Tests in Tasks 3 and 4.
4. **A night that half-fails**: one Clerk XML unreachable, Open States 429 mid-run → yesterday's docs stay, page shows "Counts as of" the old date; the bill index still builds. Test in Task 2.
5. **Draft adds facts**: reader writes "Please vote no." and the model returns "…which costs $35…" → guard rejects; the reader's text is never sent anywhere (no `fetch` spy calls). Test in Task 6.

## File map and parallel work

| Task | Files | Runs alongside |
| --- | --- | --- |
| 1. Core types and counting | `packages/core/src/legislator/{types,count,wording}.ts`, `packages/core/src/index.ts`, tests + fixtures under `packages/core/test/{legislator*.test.ts,fixtures/legislator/}` | nothing (blocks all) |
| 2. Nightly builds | `functions/src/legislators/{billStatusFull,members,wisconsin,build}.ts`, `functions/src/index/build.ts` (one call after the index), `functions/test/legislators.*.test.ts`, `functions/test/fixtures/legislators/` | Task 4 |
| 3. Callables | `functions/src/legislators/{getLegislator,directory}.ts`, **`functions/src/index.ts`**, `rules-test/rules.test.ts` | Task 4 (after 2: same `index.ts`) |
| 4. Record page | `packages/ui/src/legislator/{LegislatorPage,StageTiles,BillsTable}.tsx`, **`apps/web/src/{routes,App,services,firebase}.ts(x)`**, **`apps/extension/{legislator.html,vite.config.ts,src/pages/legislator.tsx}`**, **`packages/ui/src/index.ts`**, `apps/web/e2e/{fakeServices,legislator.spec}.ts` | Tasks 2–3 |
| 5. Your issues (on device) | **`packages/ai/src/{private,reader,index}.ts`**, `packages/ui/src/legislator/YourIssues.tsx` | Task 6 (disjoint asks; `private.ts` merge is two adjacent lines) |
| 6. Take action + draft | `packages/ui/src/legislator/{TakeAction,DraftDialog,myLegislators}.ts(x)`, **`packages/ui/src/bill/BillPage.tsx`** (one slot; plan 0D owns the layout) | Task 5 |
| 7. Legislator links (D3a) | **`packages/core/src/record.ts`** (`sponsor.id`), **`functions/src/lookupBill.ts`** (cache check), **`apps/extension/src/panel/BillCard.tsx`**, `BillPage.tsx` header | after 4 |
| 8. Docs and verification | `README.md`, `docs/decisions/*`, `docs/LEARNING-LOG.md`, GAP-LIST, handoff, `docs/qa/2026-11-30/4-*` | last |

**Shared files (bold) touched:** routes and App (new `/legislator/:id`, nav current = Docket, no new nav item), `functions/src/index.ts`, `functions/src/index/build.ts`, `packages/ai/src/private.ts`, `BillPage.tsx`, `BillCard.tsx`, `record.ts`, `lookupBill.ts`, extension `vite.config.ts`. `firestore.rules`: **no change** (server-only collections); rules tests added. Coordinate `BillPage.tsx` with plan 0D and `BillCard.tsx` with plan 0E; the interest-profile and location stores come from plan 2a (interfaces below).

## Not in this plan
Settings and its Location dialog (2a; this plan consumes plan 2a's `Location { state: "WI"; congressional; stateSenate; assembly }` via `useDeviceSetting(store, "location")` — 2a already chose manual entry with no lookup, matching D4(a) — and an interest-profile reader `interestTopics(): Promise<string[]>` from the phase-2 profile store; until that store exists the issues card stays hidden, as PRD:505 requires); D3(b) and D4(b) unless chosen; member lens, cosponsor tracking, district tags (staffer "Later" items with no design); states beyond Wisconsin.

---

### Task 1: Core types and counting (TDD on real fixtures)
- [ ] **Step 1: Fixtures.** Save untrimmed real files: `BILLSTATUS-119hr1234.xml` (GovInfo), two more with a withdrawn cosponsor and a law (find with `grep -l sponsorshipWithdrawnDate` over one downloaded zip; record the URLs in `fixtures/legislator/SOURCES.md`); first 3 members of `MemberData.xml` + its committee list; 2 senators of `cvc_member_data.xml`; `congress-member-M001160.json`; Open States person + 2 bills for one Wisconsin legislator (captured through the emulator with the owner's key, or by the owner). Confirm the Congress.gov member-page URL pattern with one request and record it.
- [ ] **Step 2: Failing tests** (`packages/core/test/legislator.count.test.ts`): `billFromStatus(hr1234)` → `{ billId: "us-119-hr-1234", sponsorId: "B000740", sponsorParty: "R", cosponsorParties: ["D","D","R"], stage: reached 2 ("Passed the House"), topic: "Congress" }`; `crossParty` true; withdrawn cosponsor excluded; `median([])` null, `median([0,0,1,5])` 0.5, `median([7,9,12])` 9; `memberSummary(bills,"B000740")` tiles sum to `introduced`; `majority([...435 caucus codes])`; delegates (DC, PR, GU, VI, AS, MP) excluded from majority only. `legislator.wording.test.ts`: header line, majority sentence both ways and "No party…", tile labels per D5, `formatMedian(7.5)` "7.5", and `BANNED = /above|below|more than most|percentile|rank|score|grade|productive|effective|successful|failed/i` never matches any string the wording module can return (property test over all sample inputs).
- [ ] **Step 3: Run** `npx vitest run packages/core/test/legislator*` → FAIL.
- [ ] **Step 4: Implement** `types.ts` (`LegislatorRecord`, `ChamberContext`, `DirectoryEntry`), `count.ts` (`billFromStatus(xml): CountedBill | null` reusing `stageFromRecord` through a minimal `BillRecord` adapter; `memberSummary`, `median`, `majority`, `topicCounts`), `wording.ts` (every NEW string in this plan, once).
- [ ] **Step 5: Run** `pnpm test && pnpm typecheck` → PASS. **Commit** `feat(core): legislator record counting from official files`.

### Task 2: Nightly builds
- [ ] **Step 1: Failing tests** `functions/test/legislators.build.test.ts` with fake fetch: two fixture bills + member XML → `legislators/us-B000740` holds counts, `cosponsored`, `asOf`; `legislatorContext/us-house` holds medians and majority; `legislatorDirectory/us` lists entries without counts. Clerk XML 500 → no federal writes, bill index still written. Wisconsin: 429 on page 3 → no `wi` writes; budget exceeded → no writes.
- [ ] **Step 2: Run** → FAIL. **Step 3: Implement** `buildLegislators(deps)` called at the end of `runNightlyBuild` with the already-downloaded zip bytes (own try/catch, logged without member IDs); `buildWisconsinLegislators` as `onSchedule({ schedule: "30 5 * * *", timeZone: "America/Chicago", secrets: [OPENSTATES_API_KEY], timeoutSeconds: 540, retryCount: 0, maxInstances: 1 })`.
- [ ] **Step 4: Run** `pnpm test` → PASS. **Commit** `feat(functions): nightly legislator records from GovInfo, House Clerk, Senate and Open States`.

### Task 3: Callables `getLegislator` and `legislatorDirectory`
- [ ] **Step 1: Failing tests**: valid IDs `/^us-[A-Z]\d{6}$/`, `/^wi-[0-9a-f-]{36}$/`; anything else `invalid-argument`; unauthenticated rejected; missing doc `not-found`; profile older than 7 days refetched once, fresh one not; 61st call in an hour `resource-exhausted`; Congress.gov failure still returns counts with `profile: null` (page shows "Official page" hidden, everything else). Rules test: a signed-in client cannot read or write `legislators/x`, `legislatorContext/x`, `legislatorDirectory/x`.
- [ ] **Step 2: Run** → FAIL. **Step 3: Implement** and export both from `functions/src/index.ts` with `secrets: [CONGRESS_API_KEY, OPENSTATES_API_KEY], maxInstances: 5`.
- [ ] **Step 4: Run** `pnpm test && pnpm test:rules` → PASS. **Commit** `feat(functions): legislator record and directory callables`.

### Task 4: Record page (four states, both packagings)
- [ ] **Step 1: Failing tests** `packages/ui/test/LegislatorPage.test.tsx` (fake service): loading skeleton + line; not found; error + Retry re-calls; empty (zeros, all sections); success with the design's sample data renders every verbatim string; party has no colour class; tiles in fixed order; no element contains `BANNED`; D2(a) — no "3 of 9". `routes.test.ts`: `/legislator/us-M001160` → legislator route, bad IDs → not-found. `e2e/legislator.spec.ts`: desktop and 375 px; keyboard order Back link → Official page → table rows → See all; every control ≥ 44 px; table scrolls inside its card.
- [ ] **Step 2: Run** → FAIL. **Step 3: Implement** with HeroUI Card, Skeleton, Alert, Button, Link, Table (rows as links per plan 0C); web route `/legislator/:id`, extension `legislator.html?id=`; services gain `getLegislator(id)` writing the ledger row before the call.
- [ ] **Step 4: Against the design.** Screenshot `docs/qa/2026-11-30/4-legislator-{desktop,phone,loading,empty,error,notfound}.png`; open the rendered designs (URL in `mockups/README.md`) with ego-browser at 1360 × 1320 and compare region by region (shell, back link, header, notice, issues card, tiles, two cards, table); measure with `getComputedStyle`: H1 32px/600 Space Grotesk, tile number 30px, notice border `rgb(228, 231, 236)` radius 10px, badge `rgb(11, 107, 80)` on `rgb(227, 244, 238)`, table columns 110px … 110px, min-width 680px. Any copy difference not in D1–D5 is a defect.
- [ ] **Step 5: Run** `pnpm test && pnpm typecheck && pnpm test:e2e legislator` → PASS. **Commit** `feat(ui): legislator record page`.

### Task 5: "Your issues in this record" on the device
- [ ] **Step 1: Failing tests**: `matchIssueTitles({ issues, bills })` lives in `private.ts` and builds an ONLY_ON_DEVICE model (spy on `getGenerativeModel` mode); returned bill IDs not in the input are dropped; code writes "Of the 12 bills this representative introduced, 3 touch issues you follow: insulin prices (2 bills) and rent increases (1 bill)." ("senator"/"Assembly member"/"state senator" by chamber); profile empty → card absent; model unavailable → the NEW message; one on-device ledger row; no network spy calls.
- [ ] **Step 2–4:** Run → FAIL; implement; run → PASS. **Commit** `feat(ai): compare a legislator's bills with the private interest profile on device`.

### Task 6: Take action and the on-device draft
- [ ] **Step 1: Failing tests**: `myLegislators(directory, location, bill)` matches on device (WI-4 + House bill → one line; S. bill → two senators; Wisconsin AB → Assembly member); status from `cosponsored`/`sponsorId`; the four Take action states; `draftMessage({ words, billNumber, billTitle, legislatorName })` ONLY_ON_DEVICE; guard rejects digits absent from `words` and `billNumber`; Copy uses the clipboard only; ledger row "Draft a message"; directory fetch row says "Nothing about you".
- [ ] **Step 2–4:** Run → FAIL; implement (Modal + TextArea + Label + Description; card mounted in plan 0D's right-column slot); run → PASS. **Commit** `feat(ui): take action with your legislators and an on-device draft`.

### Task 7: Legislator links (D3a)
- [ ] **Step 1: Failing tests**: `fromCongressGov` sets `sponsor.id` from the bill's `sponsors[0].bioguideId`; `fromOpenStates` from the primary sponsorship's person ID; `lookupBill` refetches cached records without `sponsor.id` key; bill page header and panel card Sponsor render a link to the record (no link when `id` is null).
- [ ] **Step 2–4:** Run → FAIL; implement; run → PASS. **Commit** `feat: legislator names link to their records`. Note: `lookupBill` needs a redeploy.

### Task 8: Docs, hand count, ask before deploying
- [ ] **Step 1: Hand count** (PRD:522): for one member of Congress and one Wisconsin legislator, count bills and stages on Congress.gov / the Legislature site and compare with the emulator's record; write both counts and any difference to `docs/qa/2026-11-30/4-hand-count.md`.
- [ ] **Step 2: Decision records** (next free numbers; other plans claim numbers today): one per owner decision D1–D6, plus Claude's "counts from the nightly bulk files, not per-reader API calls" and "district matching on the device"; format per CLAUDE.md, jargon defined inline (e.g. "a median (the middle value when every member's count is lined up)"), call-maker named, **What actually happened** left blank.
- [ ] **Step 3: README**: "Where Firebase AI Logic runs" gains `matchIssueTitles` and `draftMessage` (file, function, ONLY_ON_DEVICE); data sources gain House Clerk, Senate and GovInfo BILLSTATUS; privacy section: districts never leave the device.
- [ ] **Step 4: Learning log** 2026-11-30: expected — legislator counts would need per-member Congress.gov calls; happened — the bulk files the bill index already downloads hold every sponsor, cosponsor party and action; now believe — check the data already on hand before adding an API. "In my words:" left blank. Update GAP-LIST phase 4 and the handoff.
- [ ] **Step 5: Run** `pnpm test && pnpm typecheck && pnpm -r build && pnpm test:rules && pnpm test:e2e` → PASS. **Commit** `docs: legislator records decisions, README and learning log`.
- [ ] **Step 6: Ask the owner** before `firebase deploy --only functions:buildBillIndex,functions:buildWisconsinLegislators,functions:getLegislator,functions:legislatorDirectory,functions:lookupBill` and Hosting. After a go-ahead, run the nightly job once by hand, repeat Task 4 Step 4 on `https://sidebar-law.web.app` and in the extension, and record results in the handoff.

## Contradictions found
1. Design "Signed into law" vs app "Became law"; "this session" vs a two-session Congress; "Official contact page" vs official data holding a website (D5). 2. Design shows medians on a fraction ("3 of 9") — ill-defined (D2). 3. GAP-LIST and PRD name a Who's who card; no mockup shows one (D3). 4. PRD:512 says Congress.gov member data supplies committees; it has no committees field — Clerk/Senate XML do. 5. PRD:551 syncs location to the account; CLAUDE.md's on-device list and rule 2's spirit favour device-only (plan 2a). 6. Installed firebase-functions 7.4.0 says 540 s for scheduled functions; current docs say 1,800 s (this plan uses 540). 7. Mockups README tiers the page "Later"; decision 018 makes it in scope.
