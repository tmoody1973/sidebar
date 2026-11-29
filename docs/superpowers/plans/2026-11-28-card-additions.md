# Bill Card Additions Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Four additions to the side-panel bill card: last action text plus the committee the bill was referred to, a "Found in this story" quote, a "Copy context" paragraph, and an on-device summary in the article's language.

**Architecture:** Three pure functions in `@sidebar/core` (committee parse, context paragraph, language pick) do the deciding; the pipeline carries the matched snippet and the language to each card; `BillCard` renders them. The only AI change is an optional output language on the on-device summary door. No new outbound request.

**Tech Stack:** TypeScript, React 19, HeroUI v3, Vitest (jsdom for components), `firebase/ai` 3.1.0 with Chrome's Prompt API.

**Spec:** `docs/PRD.md` ("Export and share": copied paragraph "contains only facts present in the official record"); handoff `.superpowers/sdd/HANDOFF-2026-11-28.md` item 4; `CLAUDE.md` hard rules 1–7. Rulings (Tarik, 2026-11-28 22:00 CST): committee comes from the referral action already in the record; the cloud summary stays English; card work comes before re-timing.

## Global Constraints

- Rule 2: article text (the snippet/quote) stays in the panel. It is never put in a request, the copied paragraph, or a ledger `sent` field.
- Rule 4: every fact on the card and in the paragraph comes from `BillRecord` fields fetched by code. The paragraph contains no AI text (no summary).
- Rule 7: no party colours, scores or verdicts. Careful wording ("Referred to", "Check the official record").
- Prompt API output languages: `en`, `ja`, `es`, `de`, `fr` only (Chrome docs, `/websites/developer_chrome_ai`). Declared in `expectedOutputs` at session creation.
- Cloud path (`summarizeOfficialHybrid`) unchanged: English, public bill text only.
- One primary action per card: "Save to docket" stays the only filled button. New controls are text buttons, `min-h-11` (44 px).
- Prompts live in `AiConfig` (Remote Config defaults in `packages/ai/src/config.ts`), not inline.
- Read vitest's `Test Files` line as well as `Tests`.

## Review Focus

1. Chrome cannot create a session for the article's language (`NotSupportedError`) → the card still shows an English summary (test in Task 3).
2. The quote is article text → it must not appear in the copied paragraph (test in Task 2).
3. Clipboard write rejected (panel not focused) → status line "Could not copy. Try again." and nothing thrown (test in Task 4).
4. A bill referred to several committees, or only to a subcommittee → first full committee by date, or no row (tests in Task 1).
5. Record with no sponsor or no latest action → paragraph says "not listed in the official record" rather than "null" (test in Task 2).

---

### Task 1: Referral committee from the official actions

**Files:**
- Create: `packages/core/src/committee.ts`
- Modify: `packages/core/src/index.ts` (add `export * from "./committee";`)
- Test: `packages/core/test/committee.test.ts`

**Interfaces:**
- Consumes: `BillAction` from `packages/core/src/record.ts`.
- Produces: `referralCommittee(actions: BillAction[]): string | null`.

- [ ] **Step 1: Write the failing tests** (`describe("referralCommittee")`)

```ts
const a = (text: string, date = "2025-01-03"): BillAction => ({ date, text, code: null, classification: [], chamber: null });
it("reads a federal House referral", () => expect(referralCommittee([a("Referred to the House Committee on Ways and Means.")])).toBe("House Committee on Ways and Means"));
it("reads a Senate 'read twice and referred' action", () => expect(referralCommittee([a("Read twice and referred to the Committee on Finance.")])).toBe("Committee on Finance"));
it("keeps only the first committee of a multiple referral", () =>
  expect(referralCommittee([a("Referred to the Committee on Energy and Commerce, and in addition to the Committee on Ways and Means, for a period to be subsequently determined")])).toBe("Committee on Energy and Commerce"));
it("ignores subcommittee referrals", () => expect(referralCommittee([a("Referred to the Subcommittee on Health.")])).toBeNull());
it("ignores calendar referrals and motions to commit", () =>
  expect(referralCommittee([a("Referred to calendar of 7-2-2025 pursuant to Assembly Rule 93"), a("Motion by Senator King to commit to Senate Committee on Finance with instructions rejected in Senate by Voice Vote.")])).toBeNull());
it("picks the earliest referral by date", () =>
  expect(referralCommittee([a("Referred to the Committee on Rules.", "2025-03-01"), a("Referred to the Committee on the Judiciary.", "2025-01-10")])).toBe("Committee on the Judiciary"));
it("reads Wisconsin wording (AB 300 fixture)", () => expect(referralCommittee(fromOpenStates(load("openstates-wi-2025-ab300.json"), null).actions)).toBe("Committee on Criminal Justice and Public Safety"));
it("reads a Wisconsin joint committee (AB 50 fixture)", () => expect(referralCommittee(fromOpenStates(load("openstates-wi-2025-ab50.json"), null).actions)).toBe("Joint Committee on Finance"));
it("returns null for H.R. 1, which was reported as an original measure", () => expect(referralCommittee(hr1Record().actions)).toBeNull());
```

Use the fixture loader in `packages/core/test/load.ts` and the same H.R. 1 record construction `record.test.ts` already uses.

- [ ] **Step 2: Run, expect FAIL** — `npx vitest run packages/core/test/committee.test.ts` → "referralCommittee is not a function" / import error.

- [ ] **Step 3: Implement `referralCommittee` in `packages/core/src/committee.ts`**

Match `/\breferred to (?:the )?((?:House |Senate |Joint |joint survey )?committee on [^.,;(]+)/i` on each action; collect `{ date, name: match[1].trim() }`; return the name with the smallest `date` (ties: array order). `ponytail:` comment: wording parse; an unusual referral phrase returns null (no row), never a wrong name. The leading "Subcommittee" fails the match because `committee` must follow the optional prefix directly.

- [ ] **Step 4: Run, expect PASS.**

- [ ] **Step 5: Commit** — `git add packages/core/src/committee.ts packages/core/src/index.ts packages/core/test/committee.test.ts && git commit -m "feat: read the referral committee from official actions"`

---

### Task 2: Copy-context paragraph and quote trimming

**Files:**
- Create: `packages/core/src/context.ts`
- Modify: `packages/core/src/index.ts` (add `export * from "./context";`)
- Test: `packages/core/test/context.test.ts`

**Interfaces:**
- Consumes: `BillRecord`, `StageResult`, `whereLabel`, `stageLabel`, `longDate` (`packages/core/src/labels.ts`).
- Produces: `contextParagraph(record: BillRecord, stage: StageResult): string`; `shortQuote(text: string, max = 280): string`.

- [ ] **Step 1: Write the failing tests**

```ts
it("builds the paragraph from record fields only (H.R. 1)", () => {
  const r = hr1Record();
  const p = contextParagraph(r, stageFromRecord(r));
  expect(p).toBe(`${r.displayNumber} (${r.shortTitle}), ${whereLabel(r)}. Sponsor: ${r.sponsor!.name}, ${r.sponsor!.party}, ${r.sponsor!.state}. Stage: ${stageLabel(r, stageFromRecord(r))}. Last action, ${longDate(r.latestAction!.date)}: ${r.latestAction!.text} Official record: ${r.officialUrl}`);
});
it("never includes the summary text", () => { const r = hr1Record(); expect(contextParagraph(r, stageFromRecord(r))).not.toContain(r.summaryText!.slice(0, 40)); });
it("says 'not listed' for a missing sponsor and latest action", () => {
  const r = { ...hr1Record(), sponsor: null, latestAction: null };
  const p = contextParagraph(r, stageFromRecord(r));
  expect(p).toContain("Sponsor: not listed in the official record.");
  expect(p).toContain("Last action: not listed in the official record.");
  expect(p).not.toContain("null");
});
it("uses the full title when there is no short title", () => { const r = { ...hr1Record(), shortTitle: null }; expect(contextParagraph(r, stageFromRecord(r))).toContain(`(${r.title})`); });
it("shortQuote leaves short text alone", () => expect(shortQuote("Lawmakers passed AB 50.")).toBe("Lawmakers passed AB 50."));
it("shortQuote cuts at a word boundary and adds an ellipsis", () => { const q = shortQuote("word ".repeat(100)); expect(q.length).toBeLessThanOrEqual(281); expect(q.endsWith("…")).toBe(true); expect(q).not.toMatch(/\s…$/); });
```

Latest-action text ends with a period in Congress.gov data; join it as written (no extra period). If `latestAction.text` lacks a final period, add one.

- [ ] **Step 2: Run, expect FAIL.**
- [ ] **Step 3: Implement both functions in `packages/core/src/context.ts`.** Sponsor part is `[name, party, state].filter(Boolean).join(", ")`, the same join the card uses.
- [ ] **Step 4: Run, expect PASS.**
- [ ] **Step 5: Commit** — `git commit -m "feat: context paragraph from official record fields"`

---

### Task 3: Summary in the article's language (on-device only) + decision 012

**Files:**
- Create: `packages/core/src/language.ts`; `docs/decisions/012-summary-in-article-language.md`
- Modify: `packages/core/src/index.ts`; `apps/extension/src/panel/extractPage.ts` (return `lang`); `apps/extension/src/panel/pipeline.ts` (`Page.lang?: string`); `packages/ai/src/config.ts` (new `promptSummaryLanguage`); `packages/ai/src/public.ts` (`summarizeOfficial` gains `language`)
- Test: `packages/core/test/language.test.ts`; `apps/extension/test/extractPage.test.ts`; `packages/ai/test/doors.test.ts`

**Interfaces:**
- Produces: `type SummaryLanguage = "en" | "es" | "ja" | "fr" | "de"`; `summaryLanguage(lang: string | undefined): SummaryLanguage`; `summarizeOfficial(input: { text: string; length: "card" | "page"; language?: SummaryLanguage })` (default `"en"`); `AiConfig.promptSummaryLanguage: string` default `"Write the answer in {language}."`; `extractPage()` result gains `lang?: string`.

- [ ] **Step 1: Write the failing tests**

`language.test.ts`:
```ts
it.each([["es", "es"], ["es-MX", "es"], ["JA", "ja"], ["fr-CA", "fr"], ["de", "de"], ["en-US", "en"], ["pt-BR", "en"], ["", "en"], [undefined, "en"]])("summaryLanguage(%s) is %s", (input, out) => expect(summaryLanguage(input)).toBe(out));
```
`extractPage.test.ts`: `it("reads the page language from <html lang>")` → set `document.documentElement.lang = "es"`, expect `extractPage().lang` toBe `"es"`; with `lang=""` expect `undefined`.
`doors.test.ts` (use the existing fakes for `getGenerativeModel` / on-device run):
```ts
it("asks the device for a Spanish summary when the article is Spanish", ...) // model created with onDeviceParams.createOptions.expectedOutputs[0].languages = ["es"], inputs ["en"]; prompt ends with "Write the answer in Spanish."
it("keeps English with no extra sentence by default", ...)                     // expectedOutputs languages ["en"]; prompt has no "Write the answer in"
it("falls back to English when the device cannot write the language", ...)     // first run rejects with DOMException name "NotSupportedError"; second call uses ["en"]; result text from the second call
it("hybrid summary stays English", ...)                                        // summarizeOfficialHybrid prompt has no "Write the answer in"; createOptions languages ["en"]
```

- [ ] **Step 2: Run the three test files, expect FAIL.**

- [ ] **Step 3: Implement.**
  - `summaryLanguage`: primary subtag (`split("-")[0].toLowerCase()`), returned if in the list, else `"en"`.
  - `extractPage`: `lang: document.documentElement.lang || undefined` on both return paths.
  - `public.ts`: `onDeviceSummaryModel(language: SummaryLanguage = "en")` builds `createOptions` `{ expectedInputs: [{ type: "text", languages: ["en"] }], expectedOutputs: [{ type: "text", languages: [language] }] }`. Names map `{ es: "Spanish", ja: "Japanese", fr: "French", de: "German" }`; for non-English append ` ${config.promptSummaryLanguage.replace("{language}", name)}` to the instruction. On a `NotSupportedError` for a non-English language, retry once in English. `TEXT_IO` and `getModelStatus` stay English. `@sidebar/ai` may import the type from `@sidebar/core` only if it already depends on it; otherwise declare the same union in `public.ts` and export it.
- [ ] **Step 4: Run, expect PASS.**
- [ ] **Step 5: Write `docs/decisions/012-summary-in-article-language.md`** in the decision-log format (Decision, Why this came up, Options, What we chose and why — "Tarik chose: on-device matches the article; the cloud stays English so the article's language never leaves the device", What we gave up — a Spanish reader without the model gets English, How we'll know — C7 La Nacion card summary in Spanish, What actually happened — **blank**). Define "Prompt API" inline on first use.
- [ ] **Step 6: Commit** — `git commit -m "feat: on-device card summary in the article's language (decision 012)"`

---

### Task 4: Card shows action text, committee, quote and Copy context

**Files:**
- Modify: `apps/extension/src/panel/pipeline.ts` (card result gains `quote` and `language`); `apps/extension/src/panel/BillCard.tsx`
- Test: `apps/extension/test/pipeline.test.ts`; Create `apps/extension/test/BillCard.test.tsx`

**Interfaces:**
- Consumes: Task 1 `referralCommittee`, Task 2 `contextParagraph` / `shortQuote`, Task 3 `summaryLanguage` / `summarizeOfficial({ language })`.
- Produces: `CardResult` card variant `{ kind: "card"; record; stage; assumed; votes; quote: string; language: SummaryLanguage }`.

- [ ] **Step 1: Write the failing tests**

`pipeline.test.ts`: `it("passes the matched snippet and the article language to the card")` → page with `lang: "es"`; expect card `quote` equal to the candidate's snippet and `language` `"es"`.
`BillCard.test.tsx` (`// @vitest-environment jsdom`; `vi.mock("@sidebar/ai")` so no summary runs; stub `globalThis.chrome` with `tabs.create` and `runtime.getURL`):
```ts
it("shows the latest action text under its date", ...)       // record.latestAction.text visible
it("shows 'Referred to' with the committee", ...)            // AB 300 record → "Committee on Criminal Justice and Public Safety"
it("hides the committee row when there is no referral", ...) // H.R. 1 → no "Referred to" text
it("shows the story quote under 'Found in this story'", ...)
it("copies the context paragraph and says so", ...)          // navigator.clipboard.writeText called with contextParagraph(record, stage); status "Copied. It has only facts from the official record."
it("says when copying fails", ...)                           // writeText rejects → status "Could not copy. Try again."
it("keeps Save to docket as the only primary button", ...)   // getAllByRole("button") — only "Save to docket" is the HeroUI Button
```

- [ ] **Step 2: Run both files, expect FAIL.**

- [ ] **Step 3: Implement.**
  - Pipeline: `quote: c.snippet, language: summaryLanguage(page.lang)` on the card push.
  - `BillCard`: in the `Last action` `dd`, render the date, then `record.latestAction.text` on its own line (`text-[13px] font-normal text-[#344054]`). New `col-span-2` row `Referred to` → `referralCommittee(record.actions)`, only when non-null. Below the grid, a `<figure>` with `<figcaption className="text-xs text-[#475467]">Found in this story</figcaption>` and `<blockquote className="border-l-2 border-[#D0D5DD] pl-3 text-[13px] text-[#344054]">{shortQuote(result.quote)}</blockquote>`. In the footer link row, a text `<button type="button" className="min-h-11 text-sm font-medium text-[#1F4FD8] underline">Copy context</button>` that calls `navigator.clipboard.writeText(contextParagraph(record, stage))` and sets a `role="status"` line with the copy above.
  - `useCardSummary(text, label, language)`: pass `language` to `summarizeOfficial` only. The `cloud` branch calls `summarizeOfficialHybrid` unchanged.
- [ ] **Step 4: Run, expect PASS.** Then run the whole suite `npx vitest run` (check the `Test Files` line), `npm run typecheck` (or the repo's typecheck script), and `npm run build -w apps/extension` → `apps/extension/dist` updated.
- [ ] **Step 5: Commit** — `git commit -m "feat: card shows last action, committee, story quote and Copy context"`

---

### Task 5 (Tarik's Chrome, after re-timing): live check

Not code. After the Chrome restart: reinstall `apps/extension/dist`, open one federal story (A1) and the Spanish La Nacion story (C6). Check: action text and committee appear; quote matches the article; Copy context pastes the paragraph; C6 summary is Spanish (if it shows a card) with the On-device badge. Record results in `docs/qa/article-tests.md` notes.
