# Bill Index From Official Descriptions and Subject Headings — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

## Amended during execution (2026-11-30)

The tasks below are the plan as written. Where the code differs, the code is right. Each line is a `Ruling:` in the controller's ledger (`.superpowers/sdd/2026-11-30-bill-index-official-descriptions/progress.md`) that changed what this plan says:

- `POLICY_AREAS` (packages/core/src/policyAreas.ts) and the export of `STOP_WORDS` belong to Task 3, not Task 4; the list has 32 names (31 seen in the House archive plus "Social Sciences and History"), and "Private Legislation" is known but never offered to the model.
- Record title is the `Display Title` item, not "the short title if any"; subjects are capped at 30 (policy area plus 29 terms), not 12; parsing must not depend on indentation; `fieldCoverage` lets the build refuse an index whose coverage collapses.
- Task 1 was reopened: Wisconsin pages overlap, so a line's heading comes from its own `data-path`, not its position or a carry; the "carry" and "lastHeading" parts of Task 1's API were removed.
- Summary text is decoded in two layers, and a leading copy of the bill's own title is dropped whatever tag wraps it.
- Wisconsin special-session bills are skipped; only `session/{session}/REG/...` links count.
- Storage: chunks live at `billIndex/{id}/chunks/{builtAt}-{n}` (written first, then `meta`, then older chunks deleted), not `chunks/{n}`; each chunk stores its bills as one JSON string `{ json }`, not `{ bills: [...] }`; a damaged `meta` fails open.
- New-session guards: the federal subjects check counts only bills over 60 days old (skipped under 100), and Wisconsin's 100-heading floor applies only past 50 pages, so the build does not fail every night in January 2027.
- Ranking is BM25 (heading x3, line x2, title x2), not the per-keyword 3/2/2/1 rule; policy areas boost federal bills x1.5; the search stays in the Cloud Function, not on the device.
- `subjects` on a result is strict (a heading containing every word of one phrase of two or more content words), and the panel counts a heading tie only when a shared title word is not one of the heading's words; one search phrase's shared words count as one tie; nine more description words join the boilerplate list; a federal policy area is never a matched heading.
- The tokenizer keeps two-letter and numeric tokens ("AI", "702") and drops a named list of function words.
- The response carries `source: "index" | "live"` (callable option `withSource: true`; old panels get the plain array); `searchRelated` runs at 512 MiB; a throw inside the index search is logged and falls back to the live search; the live path no longer logs the phrase-cache key.
- The official description line is not shown on the related-bills card (the mockup has no place for it); it is the judge's input. For a Wisconsin index candidate the card shows the best-matching description line, because the subject index holds no bill titles.
- Ledger: the search row is written before the words leave, with the live wording, and corrected by `ledger.amend` to the index wording when the answer's source is "index"; policy areas sent appear as " Policy areas: A; B."; the four shipped sentences (consent cards, panel prompt, footer) name policy areas and descriptions.
- Wisconsin's site returned HTTP 429 to Google Cloud, so the Wisconsin index was built once from the owner's computer (his choice, 09:13 CST); the nightly cloud run keeps failing for Wisconsin and the index is unused after 72 hours (decision 025).

**Goal:** A story with no bill number is matched against an index Sidebar builds each night from the legislatures' own plain-language descriptions and subject headings, so bills are found even when a story and a formal title share no words.

**Architecture:** A scheduled Cloud Function rebuilds two indexes nightly: Congress (from GovInfo's bulk bill-status files: title, policy area, subject terms, summary, sponsor) and Wisconsin (from the Legislature's Subject Index to Legislation: headings and one staff-written line per bill). Each index is stored as chunked documents in a server-only Firestore collection. `searchRelated` searches the stored index in memory and returns, with each bill, the official headings and description line that matched; it falls back to today's live per-phrase search when no fresh index exists. The model also picks up to two policy areas from the official fixed list. The panel judges with the description, and writes reasons from the headings.

**Tech Stack:** TypeScript, Cloud Functions for Firebase v2 (`firebase-functions` 7.4.0: `onSchedule`, `onCall`), `firebase-admin` 14.5.1 (Firestore), Node 22 (`node:zlib`), Firebase AI Logic `firebase/ai` (unchanged doors), Vitest.

**Spec:** `docs/decisions/024-related-bills-from-an-index-of-official-descriptions.md`. Evidence: `.superpowers/sdd/2026-11-30-subject-index/INVESTIGATION-2026-11-30.md` (real requests of 2026-11-30: URLs, field names, page structure). Baseline to beat: `.superpowers/sdd/2026-11-30-related-bills-two-places/` (`related-set.md`, `out-related-device-2.json`, `out-related-cloud-2.json`).

## Global Constraints

- CLAUDE.md hard rules 1–7 hold. No new model call is added anywhere; no embeddings; nothing but search words, member IDs and (new) up to two policy-area names leaves the device for a search. The index holds public record text only and no reader data.
- Rule 4: every bill, title, description and heading comes from an official source fetched by code. The model picks search words and fixed choices; it supplies no fact.
- Rule 6: no key in the repo. The two sources used here need no key.
- Sources, exactly: `https://www.govinfo.gov/bulkdata/BILLSTATUS/{congress}/{type}/BILLSTATUS-{congress}-{type}.zip` for types `hr`, `s`, `hjres`, `sjres`; `https://docs.legis.wisconsin.gov/document/subjectindex/{session}/A`, then every `Down` link (`div.navigation a` whose href contains `down=1`) until none remains.
- Be a polite client: one request at a time to each host, at least 300 ms between Wisconsin requests, `User-Agent: Sidebar-index-builder (public legislative data)`, no personal details in any request.
- Record shape: `IndexedBill = { billId: string; title: string; lines: string[]; subjects: string[]; sponsorId: string | null; updated: string }`. `billId` as elsewhere (`us-119-hr-6644`, `wi-2025-ab-722`). `lines`: official plain-language descriptions (Congress: the newest summary's text, tags removed, first 400 characters; Wisconsin: each index line for the bill, at most 6, each at most 300 characters). `subjects`: Congress: policy area first, then subject terms (at most 12); Wisconsin: the headings the bill is filed under. `updated`: latest action date `YYYY-MM-DD`, or `""`.
- Storage: `billIndex/{us-119 | wi-2025}` = `{ builtAt: number; count: number; chunks: number }`; `billIndex/{id}/chunks/{n}` = `{ bills: IndexedBill[] }`, each chunk at most 600 KB of JSON. No Firestore rule may match `billIndex` (clients cannot read or write it). A build writes its chunks first and the meta document last, and never replaces a good index with one that has fewer than half as many bills.
- An index older than 72 hours, or missing, is not used: `searchRelated` then runs today's live search unchanged.
- The callable stays backward compatible: installed panels send no `policyAreas` and ignore new fields.
- No new dependencies unless Task 1's zip reader cannot be done with `node:zlib` (then stop and report; do not add one silently). Immutable updates. Test first for every behaviour change.
- Look up before coding (Context7 or the Firebase docs tool, and say what was checked): `onSchedule` in `firebase-functions` 7.4.0 (schedule syntax, time zone, memory, timeout); Firestore document size limits and batched writes in `firebase-admin` 14.5.1.
- Exact copy: reasons `Congress.gov files this bill under “{subject}”.` and `The Wisconsin Legislature's subject index files this bill under “{heading}”.`; ledger source names `Sidebar's index of Congress.gov records` and `Sidebar's index of the Wisconsin Legislature's subject index` (in place of `Congress.gov and GovInfo` / `Open States` when the index answered).

## Review Focus

1. **A layout change at either site:** a page that parses to zero entries, or half as many as last night, must fail the build loudly and leave last night's index in place; the search keeps working.
2. **Old index, no index, half-written index:** the search uses a complete index under 72 hours old or the live search, never a mix; a reader never sees an error because the index is missing.
3. **The Wisconsin budget bill** appears under dozens of headings with a different line each time: it is one bill with at most six lines, and it must not outrank a bill that is about the story.
4. **Version skew both ways:** new panel with an old function (no `subjects`, no `line`); old panel with the new function.
5. **Names:** a policy area or heading is never built from, or matched against, a lawmaker's name; the search words still pass the name filter before they are sent.

---

### Task 1: Parsers for the two official sources, with real fixtures

**Files:**
- Create: `functions/src/index/billStatus.ts`, `functions/src/index/wiSubjectIndex.ts`, `functions/src/index/zip.ts`, `functions/src/index/types.ts`
- Create fixtures (real, trimmed): `functions/test/fixtures/BILLSTATUS-119hr6644.xml` (cut to the elements used), `functions/test/fixtures/wi-subject-index-D.html` (one real page), `functions/test/fixtures/two-bills.zip` (two small XML files zipped)
- Test: `functions/test/index.parsers.test.ts`

**Interfaces:**
- Produces: `IndexedBill` (Global Constraints) in `types.ts`.
- Produces: `parseBillStatus(xml: string): IndexedBill | null` (null when the file has no bill number or title).
- Produces: `parseSubjectIndexPage(html: string, session: number): { entries: { heading: string; line: string; billId: string }[]; next: string | null }` (`next` = the absolute URL of the `Down` link, or null).
- Produces: `groupWisconsin(entries): IndexedBill[]` (one record per bill; `title` = its first line; `lines` unique, at most 6; `subjects` unique headings; cross-reference lines "see …" are not entries).
- Produces: `readZip(buffer: Uint8Array): Iterable<{ name: string; text(): string }>` using the archive's central directory and `node:zlib` `inflateRawSync`; throws a clear error on ZIP64 or an unsupported compression method.

- [ ] **Step 1: Fetch and trim the fixtures** with real requests (URLs in the investigation note). Keep the XML's `<titles>`, `<policyArea>`, `<subjects>`, `<summaries>`, `<latestAction>`, `<sponsors>` and the bill's type, number and congress; keep the Wisconsin page whole.
- [ ] **Step 2: Write the failing tests**
  - `parseBillStatus reads the fields of H.R. 6644`: `billId: "us-119-hr-6644"`; `title` is the short title `21st Century ROAD to Housing Act`; `subjects[0] === "Housing and Community Development"` and includes `"Housing and community development funding"`; `lines[0]` starts `"This act establishes and modifies various federal housing programs."` with no tags and at most 400 characters; `sponsorId: "W000187"`; `updated: "2025-12-17"`.
  - `a bill with no short title uses its official title`; `a bill with no summary has no lines`; `a file with no bill number is null`.
  - `parseSubjectIndexPage reads headings, lines and bills from the real D page`: an entry `{ heading: "Dairy product — Regulation", line: "Lab-grown milk in food products: requirements for sale, service, and labeling", billId: "wi-2025-ab-1024" }` exists; no entry's line starts with a heading's "see"; `next` ends with `down=1`; a page with no `Down` link gives `next: null`.
  - `groupWisconsin keeps one record per bill`: AB 50 filed under three headings with three lines → one record, three `subjects`, three `lines`; a seventh line is dropped.
  - `readZip lists both files and returns their text`; `readZip refuses an archive it cannot read with a message naming the reason`.
- [ ] **Step 3: Run** `npx vitest run functions/test/index.parsers.test.ts` — Expected: FAIL (modules do not exist).
- [ ] **Step 4: Implement** the four modules. No XML or HTML library: the fields are few and the formats were read on 2026-11-30; parse with anchored regular expressions and decode entities.
- [ ] **Step 5: Run** the same command, then `npx tsc -p functions --noEmit` — Expected: PASS; no type errors.
- [ ] **Step 6: Commit** `feat(functions): parsers for GovInfo bill status files and the Wisconsin subject index`

### Task 2: The nightly build and its storage

**Files:**
- Create: `functions/src/index/build.ts`, `functions/src/index/store.ts`
- Modify: `functions/src/index.ts` (export `buildBillIndex`)
- Test: `functions/test/index.build.test.ts`

**Interfaces:**
- Consumes: Task 1's parsers and `readZip`.
- Produces: `IndexStore = { read(id: string): Promise<{ builtAt: number; bills: IndexedBill[] } | null>; write(id: string, bills: IndexedBill[], builtAt: number): Promise<void>; count(id: string): Promise<number | null> }`, with a Firestore implementation in `store.ts` (chunks first, meta last; chunks at most 600 KB).
- Produces: `buildCongress(d: { fetchBytes(url: string): Promise<Uint8Array>; store: IndexStore; now(): Date }, congress: number): Promise<{ id: string; count: number }>` and `buildWisconsin(d: { fetchText(url: string): Promise<string>; sleep(ms: number): Promise<void>; store: IndexStore; now(): Date }, session: number): Promise<{ id: string; count: number }>`.
- Produces: `export const buildBillIndex = onSchedule({ schedule: "30 4 * * *", timeZone: "America/Chicago", memory: "2GiB", timeoutSeconds: 540, maxInstances: 1 }, …)` running both builds; one failing does not stop the other; each failure is logged with `error` severity and the source's name.

- [ ] **Step 1: Look up** `onSchedule` options and Firestore limits (Global Constraints); note what was checked.
- [ ] **Step 2: Write the failing tests** (fakes for fetch, sleep and the store)
  - `buildCongress reads the four archives, parses every bill and stores one index`: four fake zips → `store.write("us-119", bills, now)` once, bills from all four, none null.
  - `one archive failing fails the Congress build and writes nothing`.
  - `buildWisconsin follows Down links until none is left, waits 300 ms between pages, and stores one record per bill`.
  - `a build with fewer than half of last night's bills is refused and the old index stays` (store `count` 2,000, new 900 → throws an error naming both numbers; `write` not called). `the first build ever has nothing to compare with and is stored`.
  - `zero entries is a failure, not an empty index`.
  - Store: `writes chunks of at most 600 KB, then the meta document`; `read returns null when the meta is missing or names more chunks than exist`; `read returns the bills in order`.
- [ ] **Step 3: Run** `npx vitest run functions/test/index.build.test.ts` — Expected: FAIL.
- [ ] **Step 4: Implement.** The Congress number and Wisconsin session come from the existing `congressForDate` and `wiSessionForDate`.
- [ ] **Step 5: Run** `npx vitest run functions/test`, `npx tsc -p functions --noEmit`, `pnpm -F functions build` — Expected: PASS; builds.
- [ ] **Step 6: Commit** `feat(functions): a nightly index of official bill descriptions and headings`

### Task 3: Search the index

**Files:**
- Create: `functions/src/index/search.ts`
- Modify: `functions/src/searchRelated.ts` (use the index when fresh; live search otherwise), `functions/src/index.ts` (wire the store)
- Test: `functions/test/index.search.test.ts`, `functions/test/searchRelated.test.ts`

**Interfaces:**
- Consumes: `IndexStore.read`, `IndexedBill`.
- Produces: `searchIndex(bills: readonly IndexedBill[], keywords: readonly string[], opts: { policyAreas: readonly string[]; memberIds: readonly string[] }): RelatedBill[]`.
- Produces: `RelatedBill` gains `subjects: string[]` (the official headings that matched a keyword, at most 3) and `line: string | null` (the description line that matched best); both `[]` / `null` from the live search.
- Produces: the callable accepts optional `policyAreas: string[]` (at most 2, each from `POLICY_AREAS` in Task 4; anything else is refused as `invalid-argument`).
- Produces: `RelatedDeps.indexStore: IndexStore`; an in-memory copy per function instance, re-read after 1 hour.

- [ ] **Step 1: Write the failing tests**
  - Scoring, per keyword, on lower-cased words with a trailing "s" removed and the stop words of `packages/core/src/fit.ts` dropped (export that list; do not copy it): every word of the keyword in one heading → 3; in one description line → 2; in the title → 2; at least half the words in a line or title → 1; the bill's score is the sum over keywords; ×1.5 when a Congress bill's policy area is one of `policyAreas`; +2 when `sponsorId` is in `memberIds`. Tests: one case per rule, plus `a bill no keyword touches is not returned` and `a sponsor's bill with no keyword match is returned with matched []`.
  - `returns at most 20, best first, newer first on a tie`; `matched lists the keywords that scored, in request order`; `subjects lists only headings that matched`; `line is the best-matching description`.
  - Review Focus 3: `a bill filed under thirty headings does not outrank a bill whose one heading and one line both match` (cap a bill's score from headings at one heading per keyword).
  - Handler: `uses the index when it is under 72 hours old and makes no upstream request`; `falls back to the live search when the index is missing, older than 72 hours, or unreadable`; `refuses an unknown policy area`; `an old panel's request (no policyAreas) still works`.
- [ ] **Step 2: Run** `npx vitest run functions/test/index.search.test.ts functions/test/searchRelated.test.ts` — Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** `npx vitest run functions/test`, `npx tsc -p functions --noEmit` — Expected: PASS.
- [ ] **Step 5: Commit** `feat(functions): related search reads the nightly index, with the live search as fallback`

### Task 4: The model picks policy areas; the panel uses descriptions and headings

**Files:**
- Create: `packages/core/src/policyAreas.ts` (export `POLICY_AREAS`, the official Congress.gov list)
- Modify: `packages/ai/src/reader.ts` (`Issues.policyAreas`, schema, prompt default in `config.ts`), `apps/extension/src/panel/related.ts`, `apps/extension/src/firebase.ts`, `packages/core/src/sentSummary.ts` (source names), `apps/extension/src/panel/RelatedBills.tsx`
- Test: `packages/ai/test/reader.test.ts`, `apps/extension/test/related.test.ts`, `packages/core/test/sentSummary.test.ts`, `apps/extension/test/App.states.test.tsx`

**Interfaces:**
- Consumes: `subjects`, `line` on each candidate (Task 3).
- Produces: `POLICY_AREAS: readonly string[]`, Congress.gov's published list of policy areas (read the official page and confirm against the distinct `<policyArea>` values in the real `hr` archive before coding; record both in the task report). Task 5's dry run fails if the built index holds an area the list lacks.
- Produces: `Issues.policyAreas: string[]` (0 to 2, each in `POLICY_AREAS`; anything else dropped). Prompt addition, verbatim: ` policyAreas: up to 2 of the listed policy areas that the story is about; none if no listed area fits.`
- Produces: `findRelated` sends `policyAreas` on the `us` search only; judges each bill by `title`, plus ` — {line}` when the line differs from the title, cut to 300 characters; a heading that matched counts as the second tie of decision 023; reasons: the heading sentence first (Global Constraints), then the existing sentences.
- Produces: `RelatedPick.line?: string`, shown under the title on every card that has one.

- [ ] **Step 1: Write the failing tests** — reader: areas outside the list are dropped, more than two are cut, the schema carries the enum; related: `policyAreas` sent to `us` only; the judge receives the description; a matched heading passes a "same subject area" verdict that shares one title word; the heading reason is written with the right source sentence for each place; a candidate with no `subjects` (older function) behaves exactly as today; sentSummary: both source names parse and the footer sentence is unchanged; card: the description line renders when present.
- [ ] **Step 2: Run** `npx vitest run packages apps/extension/test` — Expected: the new tests FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** `npm test`, `npm run typecheck`, both app builds — Expected: PASS.
- [ ] **Step 5: Commit** `feat: the model picks official policy areas; the panel judges and explains with official descriptions and headings`

### Task 5: First build, deploy, measure, record

**Files:**
- Modify: `README.md` (data sources; how related bills are found; the nightly job), `docs/LEARNING-LOG.md`, `firestore.rules` only if a rule would otherwise match `billIndex` (it must not)
- Create (git-ignored workspace): `out-index-device.json`, `out-index-cloud.json`, a build report

- [ ] **Step 1: Dry run on this machine.** Run both builders against the real sources with a store that writes to disk. Report: bills per source, index size, chunk count, time, memory, the Wisconsin page count, any page that failed to parse. Expected: about 15,000 Congress bills and 2,000–3,000 Wisconsin bills; every one of the hand-found bills in `related-set.md` is present in the index.
- [ ] **Step 2: Ask Tarik before deploying** `buildBillIndex` and `searchRelated`, and before the first real build writes to production Firestore. Then deploy, trigger the build once, and confirm the two meta documents.
- [ ] **Step 3: Measure** the same eleven stories on the device and in the cloud with `batch-related.js`. Compare with run 2: on-topic bills shown out of the 55 hand-found (was 5 on the device), clearly unrelated bills (was 0 device, 1 cloud), stories with nothing shown (was 3 device, 1 cloud), seconds per search, and the time `findIssues` takes with the policy-area list (before: about 4–12 s on the test machine).
- [ ] **Step 4: If any shown bill is unrelated, or a search is slower than before, stop and report** with the story and the cause. Do not tune to pass.
- [ ] **Step 5: Write** the README and learning-log entries (leave "In my words" blank); commit `docs: related bills are found in a nightly index of official descriptions`.
