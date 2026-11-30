# Full Product 3B: Policy Ideas Found in a Story With No Bill Number — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** When a story cites no bill number and the reader presses "Look for related bills", the panel shows `mockups/ExtIssue.dc.html`: one card per policy idea, each with a quote that code has found word for word in the article, the related bill code sorted under it (stage line, "Related because", Save to docket) or "No pending legislation found…" with "Watch this topic". When no quote can be confirmed, the panel shows the related-bills layout of `mockups/PanelRelated.dc.html` (topic chips, count, stage + Save on each bill, one "Watch this topic").

**Architecture:** One on-device question still reads the story: `findIssues` (packages/ai/src/reader.ts) gains an `ideas` field, so both doors (private on-device, consented cloud) get it with no new call and no change to the cloud allowance. Code decides everything else: `findQuote` (packages/core) keeps a quote only if it is in the article and shows the article's own characters; `findRelated` (panel/related.ts) searches each place once, as today, and files each judged bill under the idea whose own search phrase found it. Stage comes from `lookupBill` per shown bill (decision D5). "Watch this topic" calls an interface owned by plan 3A.

**Tech Stack:** React 19.3.1, `@heroui/react` 3.2.8 (`Card`, `Button`, `Chip`, `Link`, `Skeleton`; all confirmed in the installed `dist/components`), Tailwind CSS 4.3.5, Firebase JS SDK 13.4.0 (`firebase/ai` via `@firebase/ai` 3.1.0), Vitest 5.1.2 + Testing Library. No new dependency.

**Spec:** `mockups/ExtIssue.dc.html` and `mockups/PanelRelated.dc.html` (every line and the `renderVals()` sample data), `mockups/States.dc.html` panel "No bills", `mockups/README.md`; `CLAUDE.md` rules 2, 4, 5, 7; `.superpowers/sdd/2026-11-29-full-product/{GAP-LIST,audit-A-extension}.md` (phase 3; conflict 4); decisions 010, 013, 014, 019, 022, 023, 024.

**Docs checked (2026-11-30):** Context7 `/firebase/firebase-js-sdk` (13.4.0 not indexed; current docs served): `Schema.object({ properties, optionalProperties })`, `Schema.array({ items, minItems, maxItems })`; confirmed in the installed `@firebase/ai@3.1.0/dist/ai-public.d.ts` (lines 2595–2616). On-device input limit: 9,216 tokens measured 2026-11-29 (plan `2026-11-29-batch-bill-checks.md` l.18; 600 characters ≈ 181 tokens, so about 3.3 characters per token). HeroUI: `Chip` (`color`, `size`, `variant`, renders a `span`), `Card`, `Button`, `Link`, `Skeleton` read from `node_modules/.pnpm/@heroui+react@3.2.8…/dist/components/*/*.d.ts`.

---


> **Owner approval (2026-11-30, 11:03 CST, Tarik, AskUserQuestion):** every routine decision in this plan takes its RECOMMENDED option. Cross-plan rulings: topic watches are stored in the reader's account as the opt-in, checked nightly on the server (3a W1); the "Moved" and "Hearing" tags are GREY with the word, because amber is reserved for cloud sends (overrides the designs; 3a W6 and 5 D5). Build now (before the ~3:15 PM CST freeze): 0D bill page, 2a settings + onboarding, 0E highlights; the rest after submission.

## Decisions needed from the owner

Recommendation first in each. Tasks are written for the recommendations.

**D1. How ideas are produced.**
- **(a) Recommended: extend `findIssues` with `ideas` (up to 3: name, quote, 1–2 search phrases).** Still one ask per search, so the cloud allowance (`findIssues: 1`) and the related consent wording ("the headline and the first 6,000 characters") do not change. Cost: a longer answer. Today's measured times for this ask: 4.5–5.6 s on a freshly restarted Mac (2026-11-29, E1), 6.3–10 s when two extra fields per lawmaker were added, 12–15 s on a memory-starved Mac (decision 013); median whole search 34 s (learning log 2026-11-30). Expect +3–6 s; Task 6 measures it. Changing the answer format can change the other fields' answers (the "nullable" lesson), so Task 6 also checks the topics did not get worse.
- (b) A second on-device ask just for ideas. Cleaner prompt, existing answers untouched. Cost: the story is read twice (~0.9 s fixed per ask plus reading 6,000 characters again, est. +5–8 s), and on the cloud door `findIssues`'s allowance becomes 2 and the consent card must say "two requests".
- (c) No model ideas; group topics by code. Cost: no quotes, so the design cannot be met.

**D2. How each idea's related bills are found.**
- **(a) Recommended: one search per place, as today; bills filed under ideas by code.** The server already returns `matched` (the phrases that found each bill). Same requests (≤2), same search ledger rows, same consent, same judging (≤8 bills, ≤2 lists of 4). Cost: the judge still asks "is this bill about the story", not "about this idea"; the idea is decided by which phrase found the bill. A bill found only by a phrase no idea owns is not shown in the ideas layout.
- (b) One search per idea per place: up to 6 requests and 6 search rows; judging per idea (up to 3 lists) raises the cloud allowance `judgeRelatedMany` 2 → 3 (cloud search could then use 8 of the 10 cloud calls per minute) and adds ~3–6 s on the device. More recall per idea.

**D3. Bills per idea. (a) Recommended: one, as designed** (best by today's order: same policy, then agreement, then code score); total shown stays ≤ 3. (b) Up to two per idea. Cost of (a): a second good bill for one idea is not shown.

**D4. Which layout. (a) Recommended: ideas layout when at least one idea's quote is confirmed; PanelRelated layout otherwise** (older function answers without `matched`, or no quote found). (b) Ideas layout only; PanelRelated never built. Cost of (a): two layouts to keep.

**D5. Stage line and Save on a related bill. (a) Recommended: `lookupBill` for each shown bill (≤3)**, the same cached function and ledger row ("Fetch official record") a numbered card uses; Save uses the record, as `saveBill` requires. Cost: the footer (decision 019, from ledger rows) will then also count the bill numbers looked up, so it cannot read "topic keywords only" as the design does. (b) Put status into the nightly index and return it with search answers. Cost: server and index change and redeploy; the Wisconsin index has no status (decision 025).

**D6. The idea's name. (a) Recommended: the model's short name, cleaned by code** (letters, digits, spaces, `'’-,`; 3–60 characters; no digits-only), shown under the "Found on-device" badge, with the confirmed quote as its evidence. It is a label, not a fact (rule 4). (b) The idea's first search phrase as its name ("rent increase notice"), no model-written label at all.

**D7. What a watch stores (for plan 3A).** (a) Recommended: only what the search already sent and the ledger already shows: the idea's search phrases, policy areas and places. Never the name or the quote (both derived from the article; rule 2). (b) Also the name, as the watch's label (new private-derived text in Firestore; needs a rule 2 exception).

**Kept from earlier rulings:** the reader still clicks "Look for related bills" before anything leaves the device (Tarik, 2026-11-28), so the ideas screen is the answer to that click, not shown on Read; reasons are written by code with "Related because:" (GAP-LIST conflict 4 default, rule 7), never the design's model-style "it sets the 60-day notice…".

## Design inventory

### ExtIssue (`ExtIssue.dc.html`, panel 420 px)
- Article side (green underlines on the three quotes, legend "Green underline: a policy idea Sidebar found on your device"): **plan 0E**. 3B hands 0E the confirmed quotes (Interfaces, Task 3).
- Panel header (existing): "Sidebar", chip "On-device model ready".
- Body: padding 16px 20px, column, gap 12px. Row: heading **"No bill numbers. 3 policy ideas found."** 14px 600; badge **"Found on-device"** 12px 500 `#0B6B50` on `#E3F4EE`, padding 4px 9px, radius 10px.
- Idea card: white, 1px `#E4E7EC`, radius 12px, padding 14px, column, gap 8px.
  - Name 15px 600 (sample "Notice before a rent increase", "Local control of rent rules", "Tax credits for below-market rents").
  - Quote 13px/1.45 `#475467`, `border-left: 3px solid #0B6B50`, padding-left 10px, in typographic quotes (sample `"require 60 days' notice before a rent increase"`).
  - With a bill: a link block (to the bill page) `#F6F7F9`, radius 8px, padding 10px 12px, gap 3px: line 1 number Space Grotesk 15px 600 ("AB 50") and stage 12px `#475467` ("Wisconsin Assembly · In committee"), space-between, baseline; line 2 title 13px `#344054` ("Notice period for rent increases (sample)"); line 3 12px `#475467` "Related because: {why}". Then **"Save to docket"**: 44px, padding 0 12px, radius 8px, 1px `#D0D5DD`, white, 13px 600 `#101828`, left-aligned.
  - Without a bill: box `#F6F7F9`, radius 8px, padding 10px 12px, 13px/1.45 `#344054`: **"No pending legislation found in Wisconsin or Congress."** Then **"Watch this topic"**: 44px, 1px `#1F4FD8`, white, 13px 600 `#1F4FD8`.
- Footer (12px/1.5 `#475467`, top rule): "Sent from this page: topic keywords only (rent increase notice, local rent rules, landlord tax credit, Wisconsin). Article text sent: none. View privacy ledger" — produced by the existing ledger sentence (decision 019), not hand-written.

### PanelRelated (`PanelRelated.dc.html`, 400 px)
- Intro 13px/1.5 `#344054`: "This story does not cite a bill. Sidebar read it on your device and searched public records for the topic."
- Chips row (wrap, gap 6px): "Topic found:" 12px `#475467`; each chip 12px 500, white, 1px `#D0D5DD`, radius 10px, padding 3px 9px (sample "rent increases", "tenant notice", "Wisconsin").
- Row: "3 related bills" 13px 600 + badge "Ranked on-device" (on-device colours).
- Bill card: white, 1px `#E4E7EC`, radius 12px, padding 14px, gap 6px: number Space Grotesk 16px 600 + stage 12px `#475467`; title 14px 500; "Why it matches: …" 13px `#475467`; "Save to docket" (36px in the design). Third sample card has no Save.
- "Watch this topic": full width, 44px, 1px `#1F4FD8`, white, 14px 600 `#1F4FD8`.
- Amber "Use the cloud for this one?" card: bill-text summary consent, **plan 0B, not here**.
- Footer: "Sent from this page: 3 topic keywords. View privacy ledger" (ledger sentence, as above).

### Contradictions found
1. Model-style reasons in both designs vs rule 4 / decision 010: code reasons kept (conflict 4 default).
2. "Why it matches:" (PanelRelated) vs "Related because:" (ExtIssue, rule 7): **"Related because:"** everywhere.
3. PanelRelated Save is 36 px vs the 44 px rule: **44 px**.
4. ExtIssue footer "topic keywords only" vs D5(a) lookups: the ledger sentence will also count bill numbers.
5. "No pending legislation found in Wisconsin or Congress." is true only when both places were searched, none failed and judging finished: code uses the places actually searched, and other wording otherwise (States below).
6. Chips: ExtIssue has none; PanelRelated's are the topic. Chips show the search phrases actually sent plus the places searched, so they cannot differ from the footer.
7. The brief's "real article fixtures from docs/qa/" do not exist: `docs/qa/` holds screenshots and test tables only. Task 1 captures short excerpts.

### States (NEW WORDING FOR THE OWNER TO REVIEW, marked NEW; others KEPT)
- **Loading** (existing skeleton + line): topics step NEW "Looking for related bills… finding this story's policy ideas."; searching and checking lines KEPT.
- **Empty**: no usable phrase: KEPT "No topic found to search for" card. Ideas found, no bill for any: ideas layout, every card in its no-bill form. PanelRelated layout with no bill: KEPT "No pending legislation found for this story" card (States "No bills") plus the "Watch this topic" button the States design shows.
- **Error**: nothing searched: KEPT "Could not search the official records" + Retry. One place failed: above the cards KEPT "Sidebar could not reach the records for Congress, so this shows Wisconsin only."; a no-bill card then reads NEW "No pending legislation found in Wisconsin. Sidebar could not reach Congress's records." Judging stopped: no-bill card reads NEW "Sidebar could not finish checking the bills it found, so it cannot say whether one matches this idea." and shows no Watch button. Stage lookup failed for one bill: stage text NEW "Status not available right now." and no Save button (the link still opens the bill page).
- **Success**: as designed. Heading singular NEW "No bill numbers. 1 policy idea found."; cloud door badge NEW "Found with the cloud" (cloud colours); Save pressed → existing "Saved" state of `useOptimisticSave`; Watch pressed → 3A's state.

## Global Constraints

- CLAUDE.md rules 1–7. Article text reaches a model only through `private.ts` or an approved `consented.ts` call; no new door, no new model call.
- Rule 4: a quote is shown only as `page.text.slice(start, end)` from `findQuote`; the model's string is never rendered. Status, title, number come from `lookupBill`/search records.
- Rule 5: no request without its existing row (`searchRelated`, `lookupBill`, `saveBill` already write theirs).
- On-device prompt for `findIssues` stays under 12,000 characters total (≈ 3,600 tokens, well inside 9,216); a test pins it.
- `apps/extension/test/cloudAllowance.test.ts` must pass unchanged: the proof that a cloud approval makes no more calls.
- Copy verbatim from the designs unless NEW or KEPT above. Colours exact as in the inventory. HeroUI as it comes; no clickable `div`s; controls ≥ 44 px; contrast ≥ 4.5:1; colour never alone.
- Public repo: article fixtures are excerpts (≤ 1,500 characters each) with their source URL and date in the first line.
- **Ask before deploying.** Nothing here deploys. If Remote Config has a published `promptFindIssues`, the new default does not take effect until the owner approves publishing the new template value (Task 2 step 6 checks).

## Review Focus

1. **Wrong quote**: the model returns a paraphrase, a quote stitched from two sentences, or one with changed words. Expected: the idea is dropped; nothing is shown as "from the story". Pinned in Task 1 (`findQuote`) and Task 3 (idea dropped).
2. **Wrong card under the wrong idea**: a bill found by idea A's phrase that also matches B's, or found only by a general topic phrase. Expected: shown under the idea owning most of its matched phrases (ties: first idea), never under an idea none of whose phrases found it. Task 3.
3. **Half a search**: one place fails or judging stops. Expected: no card says "No pending legislation found in Wisconsin or Congress". Task 3 + Task 4.
4. **Names**: an idea phrase holding a lawmaker's surname is blocked like any phrase; an idea left with no phrase was not searched and is not shown (never "No pending legislation"). Task 3.
5. **Moved on**: lookups, Save or Watch settling after the reader opened another article must not change the new view (`v.page === page` guard, as `lookForRelated` does). Task 5.

---

## File map and parallel work

| Task | Files it may touch | Runs alongside |
| --- | --- | --- |
| 1. Fixtures + quote finder | Create `packages/core/src/quote.ts`, `packages/core/test/quote.test.ts`, `packages/core/test/fixtures/articles/*.txt`; modify `packages/core/src/index.ts` (one export line) | Task 2 |
| 2. Ideas from the reader | `packages/ai/src/reader.ts` (`Issues`, `ISSUES_SCHEMA`, `findIssues`, new `cleanIdeas`), `packages/ai/src/config.ts` (`promptFindIssues` default), `packages/ai/src/private.ts` (type re-export), `packages/ai/test/reader.test.ts` | Task 1 |
| 3. Ideas in the related search | `apps/extension/src/panel/related.ts`, `apps/extension/test/related.test.ts` | Task 4 (against the types below) |
| 4. Panel components | Create `apps/extension/src/panel/{PolicyIdeas,RelatedPickCard,TopicChips}.tsx`; modify `RelatedBills.tsx`; `packages/ui/src/Badge.tsx` (optional `label`); tests `apps/extension/test/{PolicyIdeas,RelatedBills}.test.tsx` | Task 3 |
| 5. Wiring | `apps/extension/src/panel/{Results,App}.tsx`, `apps/extension/test/App.test.tsx` | nothing (after 3, 4) |
| 6. Chrome measurement + design check | `.superpowers/sdd/2026-11-30-related-bills-two-places/batch-related.js` (read ideas), `docs/qa/<date>/3b-*.png` | nothing (after 5) |
| 7. Records and docs | `README.md`, `docs/decisions/NNN-*.md`, `docs/LEARNING-LOG.md`, `.superpowers/sdd/2026-11-29-full-product/GAP-LIST.md` | nothing (last) |

**Shared files other plans may also touch:** `packages/ai/src/reader.ts` and `config.ts` (plan 4 may change `lawmakers`), `apps/extension/src/panel/{Results,App}.tsx` (0E highlights, 2A settings, 3A watch wiring), `packages/ui/src/Badge.tsx`, `packages/core/src/index.ts`, `README.md`, `docs/LEARNING-LOG.md`, `GAP-LIST.md`, and decision numbering (take the next free number when writing, not now). Rebase on whatever landed first; keep edits to these files to the lines named.

## Not in this plan

In-article underlines and legend (0E, consumes `ideas[].quote`); the watch itself, its storage, matching and page (3A, provides `StartWatch`); the amber bill-text consent card (0B); "What this means for you" (2A).

---

### Task 1: Article fixtures and the quote finder

**Files:** Create `packages/core/src/quote.ts`, `packages/core/test/quote.test.ts`, `packages/core/test/fixtures/articles/{s2,s4,s8,e2,mockup-rent}.txt`; modify `packages/core/src/index.ts`.

**Interfaces:** Produces `findQuote(text: string, quote: string): { start: number; end: number } | null`.

- [ ] **Step 1: Capture fixtures.** For S2, S4, S8 and E2 (URLs in `related-set.md` and `batch-related.js`), save an excerpt of the text the panel's `extractPage` produces (ego-browser, open the page, run the extension's extraction or copy `main` text), ≤ 1,500 characters, first line `# <URL> (captured <date>, excerpt)`. `mockup-rent.txt`: the four paragraphs of the ExtIssue sample article verbatim.
- [ ] **Step 2: Failing tests.** Exact quote → its offsets; quote with straight `'` where the article has `’` (and the reverse), or with one space where the article has a line break → offsets of the article's span, and `text.slice(start,end)` keeps the article's characters; leading/trailing typographic quote marks on the model's string are ignored; paraphrase (one word changed), two sentences stitched, reordered words → `null`; under 12 characters or under 3 words → `null`; empty text → `null`. Use each fixture with a real sentence from it and a one-word-changed copy.
- [ ] **Step 3: Run** `npx vitest run packages/core/test/quote.test.ts` — Expected: FAIL (module missing).
- [ ] **Step 4: Implement.** Exact `indexOf` first. Else build a normalised copy of the article (quote and apostrophe variants → ASCII, every whitespace run → one space) with an index map back to the original, normalise the quote the same way, search, map back. Nothing else is normalised (not case, not dashes, not punctuation).
- [ ] **Step 5: Run** the test, then `pnpm test && pnpm typecheck` — Expected: PASS.
- [ ] **Step 6: Commit** `feat(core): find a quote word for word in the article`.

### Task 2: Ideas from the reader (both doors)

**Files:** `packages/ai/src/reader.ts`, `packages/ai/src/config.ts`, `packages/ai/src/private.ts`, `packages/ai/test/reader.test.ts`.

**Interfaces:** Produces `interface IdeaDraft { name: string; quote: string; phrases: string[] }` and `Issues.ideas: IdeaDraft[]` (0–3), exported from `@sidebar/ai`.

- [ ] **Step 1: Failing tests** in `reader.test.ts`: the `findIssues` schema has `ideas` as `Schema.array({ items: Schema.object({ properties: { name, quote, phrases } }), maxItems: 3 })` and still has the five existing fields; `cleanIdeas` drops non-objects, empty names, names failing D6's pattern, quotes over 300 characters, ideas with no phrase passing `cleanTopics` (max 2 per idea), and duplicates by lowercase quote; a missing `ideas` field gives `[]` and leaves the other fields as today (existing tests unchanged); one ask per call with task "Find the story's topics" (unchanged name: the ledger and `consented.ts` key on it); the full prompt for a 6,000-character story and 200-character headline is under 12,000 characters.
- [ ] **Step 2: Run** `npx vitest run packages/ai/test/reader.test.ts` — Expected: new tests FAIL.
- [ ] **Step 3: Implement** the schema field, `cleanIdeas`, and append to the `promptFindIssues` default: "ideas: up to 3 distinct policy ideas the story discusses. For each: name, 3 to 8 plain words naming the idea, neutral, no verdict; quote, one phrase copied exactly from the story, 5 to 25 words, that states the idea; phrases, 1 or 2 short search phrases (1 to 3 words) for that idea, in the words a bill title would use." No other prompt text changes.
- [ ] **Step 4: Run** `pnpm test && pnpm typecheck` — Expected: PASS, including `packages/ai/test/{consented,doors}.test.ts` and `apps/extension/test/cloudAllowance.test.ts` unchanged.
- [ ] **Step 5: Commit** `feat(ai): findIssues also returns up to three policy ideas with a quote and their own search phrases`.
- [ ] **Step 6: Check Remote Config** (read-only: `firebase remoteconfig:get` or the MCP `remoteconfig_get_template`). If `promptFindIssues` is published there, write the new value into the commit message and ask the owner before publishing.

### Task 3: Ideas in the related search

**Files:** `apps/extension/src/panel/related.ts`, `apps/extension/test/related.test.ts`.

**Interfaces:**
- Consumes `findQuote` (Task 1), `Issues.ideas` (Task 2).
- Produces: `RelatedPick` gains `place: Place`. `interface Idea { name: string; quote: { text: string; start: number; end: number }; phrases: string[]; pick: RelatedPick | null }`. The `related` and `none` results gain `ideas: Idea[]` (empty when no quote was confirmed or no answer carried `matched`). `quote.start/end` index `page.text`; 0E highlights `quote.text`.

- [ ] **Step 1: Failing tests** (fakes as in today's `related.test.ts`, story text from `fixtures/articles/mockup-rent.txt`):
  1. Keywords: each idea's first phrase, then each idea's second, then topics, then billTerms; deduplicated, names blocked, ≤ 5 (`MAX_PHRASES`). Still one `searchRelated` call per chosen place.
  2. An idea whose quote `findQuote` rejects is dropped; an idea whose phrases were all blocked is dropped.
  3. The eight judged slots are filled per place by taking candidates round-robin by owning idea (owner = idea owning most of `matched`, ties to the first; unowned last), then today's score order inside each idea. `judgeRelatedMany` is still called at most twice with lists of ≤ 4.
  4. Each idea's `pick` is its best owned pick by today's sort (D3); a pick owned by no idea appears in `picks` only. Total shown ≤ 3.
  5. A no-bill idea exists only as `pick: null`; the result keeps `searched`, `failed`, `stopped` so the screen can choose the wording (Review Focus 3).
  6. An answer with no `matched` field (older function) → `ideas: []` (PanelRelated layout).
- [ ] **Step 2: Run** `npx vitest run apps/extension/test/related.test.ts` — Expected: new tests FAIL; existing ones still pass.
- [ ] **Step 3: Implement** in `findRelated` only; `reasonFor`, the tie rule (decision 023) and `MAX_SHOWN` unchanged.
- [ ] **Step 4: Run** `pnpm test && pnpm typecheck` — Expected: PASS (`cloudAllowance.test.ts` unchanged).
- [ ] **Step 5: Commit** `feat(panel): file related bills under the policy idea whose phrase found them`.

### Task 4: Panel components

**Files:** Create `apps/extension/src/panel/PolicyIdeas.tsx`, `RelatedPickCard.tsx`, `TopicChips.tsx`; modify `RelatedBills.tsx`, `packages/ui/src/Badge.tsx`; tests `apps/extension/test/PolicyIdeas.test.tsx`, `RelatedBills.test.tsx`.

**Interfaces:**
- `PolicyIdeas({ ideas, searched, failed, stopped, via, status, onSave, onWatch })` where `status: Map<billId, { record: BillRecord } | "loading" | "failed">`, `onSave(record)`, `onWatch?: (idea: Idea) => Promise<void>` (button not rendered when undefined).
- `RelatedPickCard({ pick, status, onSave, compact })`: the bill block (HeroUI `Link` with `onPress` → `chrome.tabs.create(bill.html?id=…)`), stage `${whereLabel(r)} · ${stageLabel(r, stageFromRecord(r))}` from `@sidebar/core`, "Related because:", Save via `useOptimisticSave`. `Skeleton` on the stage line while loading.
- `TopicChips({ keywords, places })`: "Topic found:" + HeroUI `Chip` per phrase sent and per place searched (`PLACE_NAME`).
- `Badge` gains `label?: string` (defaults unchanged).
- `RelatedBills` becomes the PanelRelated layout: intro, chips, "{n} related bill(s)" + badge "Ranked on-device"/NEW "Ranked with the cloud", `RelatedPickCard`s, full-width Watch (when `onWatch`). The KEPT notes (failed place, stopped) stay under the intro.

- [ ] **Step 1: Failing tests:** every state in "States" above, with exact text; quote rendered in a `<blockquote>` with the article's characters; heading levels (panel `h2`, idea name `h3`); one badge per card; no "No pending legislation found in Wisconsin or Congress." when `failed` is non-empty or `stopped`; Save absent while loading or failed; every button and link ≥ 44 px (`min-h-11`); `axe` via the existing a11y helper if present, else role/name queries.
- [ ] **Step 2: Run** `npx vitest run apps/extension/test/PolicyIdeas.test.tsx apps/extension/test/RelatedBills.test.tsx` — Expected: FAIL.
- [ ] **Step 3: Implement** to the inventory's measurements with `className`.
- [ ] **Step 4: Run** `pnpm test && pnpm typecheck` — Expected: PASS.
- [ ] **Step 5: Commit** `feat(panel): policy idea cards and the related-bills layout of the designs`.

### Task 5: Wiring

**Files:** `apps/extension/src/panel/Results.tsx`, `App.tsx`, `apps/extension/test/App.test.tsx`.

- [ ] **Step 1: Failing tests:** `related.ideas.length > 0` renders `PolicyIdeas`, else `RelatedBills` (D4); after a result, `lookupBill` is called once per shown bill (≤ 3) and each settles into `status`; Save calls `saveBill(db, uid, record, ledger)`; a lookup or Save settling after `currentPage` changed leaves the new view untouched; topics-step loading line is the NEW one; the "No pending legislation found for this story" card gains Watch when `onWatch` exists; `onWatch` is undefined until 3A's `StartWatch` is importable.
- [ ] **Step 2: Run** `npx vitest run apps/extension/test/App.test.tsx` — Expected: FAIL.
- [ ] **Step 3: Implement.** Lookups reuse `lookupBill` from `apps/extension/src/firebase.ts`. Watch (after 3A lands): `onWatch = (idea) => startWatch({ phrases: idea.phrases.filter(sent), policyAreas, places: searched })` where `sent` = phrases in `related.keywords` (D7); the PanelRelated button passes all `related.keywords`.
- [ ] **Step 4: Run** `pnpm test && pnpm typecheck && pnpm build` — Expected: PASS.
- [ ] **Step 5: Commit** `feat(panel): show policy ideas for stories with no bill number`.

**Interface for plan 3A (3B consumes, 3A provides):** `type StartWatch = (input: { phrases: string[]; policyAreas: string[]; places: ("wi" | "us")[] }) => Promise<void>`, exported from `@sidebar/ui`, writing its own ledger row. If 3A names it differently, adapt the one call in `App.tsx`.

### Task 6: Chrome measurement and design check

- [ ] **Step 1:** Restart the Mac (learning log 2026-11-29: memory decides the timing); load the built extension in Google Chrome.
- [ ] **Step 2:** Extend `batch-related.js` to record per story: ideas returned, ideas whose quote was confirmed, idea names, quotes, cards per idea, no-bill ideas, total time, and the `findIssues` time from the timing marks. Run on the eleven stories (S1–S10, E2), on the device, then through the cloud door (wait for the per-minute cloud limit as the script already does).
- [ ] **Step 3:** Compare with 2026-11-30 09:18 (22 cards, 4 on the known list, 2 stories with none, median 34 s). Stop and ask the owner if: any shown quote is not in the article; any card sits under an idea it is not about (read each by hand against the official title); cards on the known list fall below 4; median rises by more than 8 s.
- [ ] **Step 4:** Screenshots at 400 and 420 px of: ideas success, no-bill idea, partial (one place blocked in DevTools), PanelRelated fallback, loading; compare line by line with both designs; save as `docs/qa/<date>/3b-*.png`.
- [ ] **Step 5:** Keyboard-only pass and VoiceOver: quote read as a quote, badge word read, focus order card by card.

### Task 7: Records and docs

- [ ] README "Where Firebase AI Logic runs": the `findIssues` rows (private and consented) say it also returns up to three policy ideas, each with a short name, a quote and its own search phrases, and that code shows a quote only when it finds it word for word in the article. Same inputs, same number of asks.
- [ ] Decision records (next free numbers): "Policy ideas come from the same on-device question as the topics" (D1), "Bills are filed under ideas by the phrase that found them" (D2/D3), "Related bills show their stage through the official lookup" (D5). Format per the user's rules; **"What actually happened" left blank**.
- [ ] `docs/LEARNING-LOG.md` entry dated the day of Task 6: expected / happened (the numbers) / now believe; **"In my words:" left blank**.
- [ ] GAP-LIST phase 3: mark ExtIssue cards, chips, stage + Save done; "Watch this topic" done only if 3A landed.
- [ ] Commit `docs: policy ideas — AI table, decisions, learning log`. **Ask before deploying** anything (Hosting, Functions, Remote Config).
