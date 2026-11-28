# Sidebar: must-have design

Date: 2026-11-28 · Status: approved by Tarik, 13:50 CST
Inputs: `KICKOFF.md`, `CLAUDE.md`, `docs/PRD.md`, `docs/users-and-features.txt`, the six must-have mockups in `mockups/`, and the first-hour test results below.
Scope: the five must-have items in KICKOFF section 2 only. Should-have items appear only where the must-have design has to leave room for them.

## 1. Intent

Sidebar shows the legislation behind a news story without the story leaving the reader's computer. A Chrome side panel reads the article with Gemini Nano on the device, code looks up the official record, and a privacy ledger shows exactly what left the machine. The submission is judged on technical implementation (including hybrid inference), design, impact and idea quality. Deadline: Monday Nov 30, 2026, 2:00 PM PT / 4:00 PM Central. Feature freeze Sunday evening.

Primary demo user: the engaged citizen. The journalist, the congressional or legislative staffer and the lobbyist drive the privacy design: for all three, "on-device only mode" is a Must in `docs/users-and-features.txt` ("Research on an unpublished story"; "Many offices restrict sending work" to outside AI).

## 2. Goals, non-goals, anti-goals

**Goals (must-have)**
1. Side panel: a story that cites a bill number produces a correct, sourced bill card with an On-device badge.
2. Save to docket; the docket shows a "Changed since you last looked" strip.
3. Bill page: header, plain-language summary, timeline, sponsors.
4. Privacy ledger: every model call and every request Sidebar's code makes, with what was sent.
5. Setup: model download and status, App Check, anonymous plus Google sign-in, Remote Config, hosted URL, Apache 2.0 licence.

**Non-goals (this design):** every should-have and Later item in KICKOFF and the PRD. Two of them are designed-for but not built here: issue-finding with related bills (should-have 1) and the cloud summary with consent (section 7.3, step 2).

**Anti-goals (failure even if it "works")**
- A card that shows the wrong bill or a wrong status. A miss is acceptable; a wrong match is not.
- Any article text, personal context or interest data reaching the cloud, by any path.
- A badge or ledger row that claims On-device when the work ran in the cloud.
- Scoring, ranking, party colours or verdicts (CLAUDE.md rule 7).

## 3. Constraints

- Every model call goes through the Firebase AI Logic client SDK (`firebase/ai`). No other Gemini SDK, no raw HTTP to Gemini, including in Cloud Functions.
- Data API keys live in Cloud Functions as secrets. The repo is public.
- Google Chrome on desktop only. Today's spike showed a Chromium-based browser exposes the `LanguageModel` interface but reports `unavailable` ("GPU blocked", no model delivery). The panel must say "Sidebar needs Google Chrome" in that case.
- On-device model: about 9,216 tokens of input (Firebase docs), roughly 35,000 characters; measured speed about 22 seconds for 12,000 characters of article on an M3 MacBook with 16 GB; one-time download of about 4 GB that took about 3 minutes, plus a further minute or two of preparation during which Chrome's progress sat at 90%.
- Cloud Functions require the Blaze pay-as-you-go plan ("to deploy functions, your project must be on the Blaze pricing plan"). Once billing is linked, all Gemini Developer API use is pay-as-you-go, and Google "usually" requires a prepayment. Budget alerts do not cap spending. Blaze is not yet enabled; Tarik enables it before the first function deploy.
- Docs before code: fetch current docs with Context7 before writing against any library; use the Firebase agent skills for Firebase setup; use the `chrome-extensions` and `modern-web-guidance` skills for extension and web platform code, and keep a `CHROMEWEBSTORE.md` in the extension package (Chrome's "Build extensions with coding agents" guidance, which Tarik asked to follow).
- Versions in use today: `firebase` 13.4.0 (`@firebase/ai` 3.1.0), Chrome 158, firebase-tools CLI via `npx -y firebase-tools@latest`.

## 4. Environment already in place

| Item | Value |
| --- | --- |
| Firebase project | `gen-lang-client-0217307669`, display name "Sidebar" (an empty Google AI Studio shell reused because the account is at its 26-project quota) |
| Hosting | Extra site `sidebar-law`, https://sidebar-law.web.app. Deploy to this site, not the default one |
| Registered app | Web app "Sidebar extension", app ID `1:356799590352:web:025c69b7efe82b073993d5`. The website needs its own registration |
| AI Logic | Not yet provisioned. Tarik runs `npx -y firebase-tools@latest init ailogic` in his own terminal (the CLI menu is locked for agents) |
| Keys | `.env.local` at the repo root holds `CONGRESS_API_KEY`, `OPENSTATES_API_KEY`, `LEGISCAN_API_KEY` for local testing only. `.gitignore` excludes it. Deployed functions read secrets from Secret Manager |
| Spike | `~/Projects/sidebar-spike` (outside the repo, throwaway). Do not copy it into the repo |

## 5. First-hour test results (KICKOFF section 3)

| Test | Result | Evidence |
| --- | --- | --- |
| 1. Nano in an extension side panel through AI Logic | **Pass.** `LanguageModel` present in the panel; `initializeDeviceModel()` succeeded; `generateContent()` in `ONLY_ON_DEVICE` with a JSON `responseConstraint` returned valid JSON and `inferenceSource: "on_device"` | Spike run in Tarik's Chrome 158, 13:22 |
| 2. App Check in the extension | reCAPTCHA providers cannot load in an extension page (MV3 forbids remote scripts). Debug tokens must not ship in a public repo. Resolved by design: the panel makes no cloud AI calls in the must-have (section 8.3) | Firebase and Chrome docs |
| 3. Data sources | Congress.gov works (title, sponsor, latest action, public URL; no stage field). Open States works with a key (dated, classified actions; correct "failed" status for WI AB 50). LegiScan works and agrees with Open States. GovInfo search works but returns one row per bill version. The Wisconsin `.json` pages have a stale `status` and no action dates. LDA.gov has a text filter `filing_specific_lobbying_issues` | Real requests with Tarik's keys and DEMO_KEY |
| 4. Cloud model | `gemini-3.5-flash-lite` (default), `gemini-4-hydrogen` and `gemini-4-neon` are all listed for AI Logic; only Neon needs Blaze; no stated limit on the cloud side of a hybrid instance | Firebase models page |
| 5. SDK names | Confirmed: `getAI`, `getGenerativeModel`, `GoogleAIBackend`, `InferenceMode` (`ONLY_ON_DEVICE`, `PREFER_ON_DEVICE`, `ONLY_IN_CLOUD`, `PREFER_IN_CLOUD`), `Schema`, `result.response.inferenceSource` (`on_device` / `in_cloud`), `onDeviceParams.createOptions`, `onDeviceParams.promptOptions.responseConstraint`, `inCloudParams.model`, and the new `model.initializeDeviceModel(onProgress)` | Firebase hybrid docs, installed SDK |

Two findings from the tests change the design and are binding:

- **The SDK can silently use the cloud in `ONLY_ON_DEVICE` mode.** In `@firebase/ai` 3.1.0, `callCloudOrDevice()` calls the cloud when no on-device adapter exists, and the adapter is only created when the global `LanguageModel` exists. So the private path must check `'LanguageModel' in globalThis` and `LanguageModel.availability(sameOptions) !== 'unavailable'` itself before every call, and refuse otherwise (verified in `node_modules/@firebase/ai/dist/esm/index.esm.js`, around line 2561).
- **A bare bill number does not identify a bill.** The spike's article said "H.R. 2"; in the 119th Congress H.R. 2 is "Reserved for the Speaker", so the article meant an earlier Congress. Every match needs its Congress or session resolved and a "does this record fit the article" check before a card is shown.

## 6. Approaches considered

### 6.1 How the extension and the web app connect (chosen: B)

| Option | What it is | Trade-off |
| --- | --- | --- |
| A. Website plus extension joined by a pass | Docket, bill page and ledger live only on the website; a one-hour sign-in pass and a page-to-extension channel connect them | One home for the docket; but on-device summaries on the website depend on the browser, so on-device only users can get an empty summary |
| **B. One app packaged twice (chosen)** | The same screens ship on the website and inside the extension as full-tab pages. The extension copy shares the panel's sign-in, local storage and working Nano | On-device is guaranteed where the real work happens; costs a second packaging, and the website copy is the lesser one |
| C. Google sign-in on both sides | No pass, no bridge | Hardest piece of extension work; empty website until signing in twice |

Chosen by Tarik after the persona check, because three of five personas require on-device only mode on the bill page.

### 6.2 How bill numbers are found (chosen: code first, model checks)

| Option | Trade-off |
| --- | --- |
| **Code spots numbers across the whole article; Nano checks each hit in context (chosen)** | First card in about a second; code never invents; misses phrasings without a pattern |
| Nano reads the whole article | Biggest AI role; 20 to 60 seconds per article and only 12,000 of 30,000 characters fit in one call |
| Both at once | Most to build; results change after they appear |

Chosen by Tarik. The on-device module is designed with two outputs (bills, issues) so issue-finding (should-have 1) is added next without rework.

### 6.3 Long or missing official summaries (chosen: a ladder by the user's setting)

A and C (and A and B) combined into the ladder in section 7.3. Chosen by Tarik after a persona check.

### 6.4 State data (chosen: federal first, Wisconsin via Open States right behind)

Wisconsin's own `.json` is unreliable (stale status, no dates). Open States returned correct status and dated actions, and works for every state. LegiScan agreed on the same bill and is reserved for related-bill search, not as a must-have fallback, because two sources that disagree create a new way to show a wrong fact. Chosen by Tarik.

## 7. The five must-haves, smallest versions

### 7.1 Side panel bill cards

Flow for one article (each model call and each request writes a ledger row; local code steps do not):

1. The user opens the panel and clicks "Read this article". The panel reads the page text with `chrome.scripting.executeScript` (needs `tabs` + `host_permissions`; `activeTab` does not work from a side-panel button).
2. **Code finds candidates** across the whole text with patterns for federal (`H.R. 123`, `HR 123`, `H. R. 123`, `S. 456`, `H.Res.`, `S.J.Res.` and similar) and Wisconsin (`AB 50`, `SB 12`, `Assembly Bill 50`, `Senate Bill 12`). Each candidate keeps one to two sentences around it.
3. **Nano checks each candidate** (`ONLY_ON_DEVICE`, JSON schema) using only its surrounding sentences plus the article's dateline if present: is this a bill reference; jurisdiction as one of `US`, `Wisconsin`, `other state`, `unclear`; and which Congress or session if the text says or implies it. `other state` and `unclear` are dropped, so a California "AB 5" story never becomes `wi-2025-ab-5`.
   *Default Congress or session (my call):* when the text does not say, code derives it from the page's publish date (meta tags such as `article:published_time`, else the visible dateline): the Congress or Wisconsin session in force on that date. With no date found, the current Congress (119th) or session (2025). Either way the choice is marked "assumed".
4. **Code looks up each candidate** through the `lookupBill` callable function (section 8.4).
5. **Fit check, three gates, all must pass (my call):**
   - Code: drop if the lookup fails, or the record is a placeholder (for example "Reserved for the Speaker", or no actions at all).
   - Code: if the article names the bill, drop if the official title shares none of its key words.
   - Nano, through the private door: given the candidate's sentences and the official title, does the title fit what the sentences describe? Answer `fits`, `does not fit` or `unsure`. Only `fits` passes. This covers bare numbers like "H.R. 1234", where any real bill would pass the code gates.
   An assumed Congress that fails is retried once with the previous Congress. Anything still unresolved is dropped and never shown. Rule applied: a miss is acceptable, a wrong match is not.
6. **The card renders** facts from the record only: number, chamber and Congress or session, short title, stage (section 7.3 rules), last action and date, sponsor, link "Official record".
7. **Plain-language summary on the card**: two sentences from the official summary, on-device (same ladder as 7.3). If no summary fits, the card shows none and links the official text.
8. Primary button "Save to docket". Secondary link "Details" opens the bill page in the extension.

States (UX rule: four per panel): loading skeleton with "Reading this article on your device…" within 200 ms; model states (section 7.5); **"No bill number found in this story"** with "Nothing was sent from this page"; record lookup failed with Retry and "Your article was not sent anywhere"; page has no readable text.

Wisconsin cards follow federal cards in build order. Must-have is complete with federal cards working end to end; Wisconsin is the next task.

### 7.2 Save to docket and the changed strip

- Save writes `users/{uid}/docket/{billId}` with `billId`, `savedAt`, `lastSeenActionDate`, `lastSeenActionText`. Nothing else. The button changes to "Saved" at once and rolls back with a message if the write fails.
- The docket page (extension copy primary, website copy too) lists saved bills: number, title, jurisdiction, stage, last action date.
- **Changed strip, no nightly job:** when the docket opens, it re-checks each saved bill through `lookupBill` (cache permitting) and lists those whose latest action differs from `lastSeenAction*`. Opening a bill updates `lastSeen*`. Known limit: a change that reverses between visits is not shown.
- Empty state: what the docket is for and how to save a first bill.
- Out of scope: topic grouping, search, filters, CSV, add by number, Download CSV button.

### 7.3 Bill page

- **Header:** number, official title, chamber and Congress or session, sponsor, current stage, primary button "Official record".
- **Timeline ("Where it stands"):** five stages, Introduced, Committee, First chamber, Second chamber, Became law (or Signed / Vetoed / Failed). Each stage has a one-line explanation. Stage is computed by code:
  - Federal: law number present means Became law; otherwise Library of Congress action codes (`1010` reported by committee, `8000` passed House, `17000` passed Senate, `28000` presented to President, `E30000` signed, `E40000` / `36000` became law) in the actions list. 29 of 59 actions on H.R. 1 had no code (Senate source). *Fallback (my call):* for actions without a code, match the action text against a short fixed list of phrases ("Passed Senate", "Passed/agreed to in Senate", "Passed House", "Passed/agreed to in House", "Presented to President", "Signed by President", "Became Public Law"). The stage shown is the highest stage reached by either method. First and second chamber are mapped from `originChamber`.
  - Under the timeline, the latest action is always shown word for word with its date, linked to the official record, so even an imperfect stage never hides the true latest step.
  - Wisconsin (Open States): action `classification` values (for example `failure`, `passage`, `referral-committee`, `executive-signature`) and the action's `organization`.
  - A bill whose session ended shows "Session ended" as text.
- **Sponsors:** sponsor and cosponsor count with party as a word and state or district, each linked to the official page. No colours for party.
- **Plain-language summary ladder** (approved):
  1. Official summary (HTML stripped) fits under the Remote Config cutoff → on-device summary, badge On-device. **Must-have.**
  2. Too long, default mode → consent card, cloud summary of the public official summary only, badge Cloud. **Right after the must-haves.**
  3. Too long, on-device only mode → optional "Summarize on this device, takes a few minutes", section by section. **If time allows.**
  4. Always: link to the official summary. When nothing can be summarized: "This bill's official summary is too long to summarize on your device." **Must-have.**
  Federal summaries: use the most recent summary version in `summaries[]`. Wisconsin: Open States `abstracts` when present, otherwise none (AB 50 had none).
- One badge per AI-written block; every fact links its source.
- Out of scope: Second opinion, Lobbying and History tabs (show only Overview), "What this means for you", Take action, Ask about this bill, Share menu, related bills.

### 7.4 Privacy ledger

- One logging module that every part of Sidebar calls. Model-call rows take their source from the SDK's `inferenceSource`, never from the caller. Request rows record the exact payload in plain words ("Bill number: H.R. 2, 118th").
- *What counts as a row (my call):* every model call, and every outbound action Sidebar's code starts:
  | Action | Ran where | What left this device |
  | --- | --- | --- |
  | `lookupBill` | Lookup | "Bill number: H.R. 2, 118th. Sidebar's server then asked Congress.gov (or Open States) for this bill." |
  | Save or remove a docket bill | Account | "Bill ID: us-118-hr-2" |
  | Load the docket | Account | "Request for your saved bill list" (one row per page open) |
  | Anonymous sign-in (first use) and `mintSignInPass` | Account | "Account sign-in request" |
  | Remote Config fetch | Account | "Request for app settings" |
  Totals stay four: Ran on this device, Sent to the cloud (cloud model calls), Public lookups, Article text sent. Account rows are listed but not totalled.
- Stored only on the device (extension local storage for the extension copy; the website copy keeps its own and says "Activity from the Chrome extension is shown inside the extension").
- Page: four totals (Ran on this device, Sent to the cloud, Public lookups, Article text sent), then rows of Time, Task, Ran where, What left this device. Clear button.
- Wording on the page: it lists every request Sidebar's code makes. It does not claim to list Firebase's own background traffic (token refresh and similar).
- Out of scope: export, filters, retention setting, reading trail.

### 7.5 Setup layer

- **Model status chip** in the panel header and on the extension's settings page: Not downloaded (button "Get the on-device model", a user click), Downloading NN%, Getting ready (the post-download stage), Ready, Sidebar needs Google Chrome, This computer cannot run the on-device model. Article text is never offered to the cloud in any state; the PRD's "use cloud for this article" button and the States mockup's "Use cloud for this article" are dropped because they contradict CLAUDE.md rule 2.
- **Sign-in:** the panel signs in anonymously on first use (`firebase/auth/web-extension`). "Open on the web" calls a callable function that mints a one-hour custom token for the caller's uid; the website signs in with it. Google sign-in happens only on the website (`linkWithPopup` on the current user, keeping the uid). Out of scope: signing a second computer's extension into an existing Google account.
- **App Check:** AI Logic is already enforced by Google for every project ("On November 2, 2026, Firebase automatically enforced App Check for Firebase AI Logic in all projects", firebase.google.com/docs/ai-logic/app-check, read by a research agent on 2026-11-28). The website uses reCAPTCHA Enterprise. The panel makes no cloud AI calls in the must-have, so it needs no App Check token yet. When the ladder's step 2 arrives, the extension gets a `CustomProvider` backed by a callable function that issues App Check tokens to signed-in users with a per-user limit. Firestore and functions are protected by auth and rules in the must-have; `lookupBill` and `mintSignInPass` do not set `enforceAppCheck` yet (approved by Tarik with the setup layer). Honest consequence: in the must-have the website's reCAPTCHA token protects only AI Logic calls, and the website makes none, so App Check is configured but not yet doing work outside AI Logic. Enforcement on functions and Firestore arrives with the extension's `CustomProvider` at ladder step 2. The README says so plainly.
- **Remote Config** (fetched in the side panel and pages, not the service worker): cloud model name, prompt texts, summary-length cutoff, with in-code defaults so the app works if the fetch fails. Default minimum fetch interval is 12 hours; the demo build may lower it.
- **Hosting** at `sidebar-law.web.app`; **licence** Apache 2.0 in the repo root and the GitHub About section.

## 8. Architecture

### 8.1 Repo layout (my call, Tarik accepted the playback)

```
sidebar/
  packages/
    ai/          the only module that calls firebase/ai
                   guard:        one function, run before EVERY ONLY_ON_DEVICE call in
                                 either door: checks LanguageModel exists and availability
                                 is not 'unavailable'; otherwise refuses (no SDK call)
                   private door: ONLY_ON_DEVICE instance(s) only; article text and
                                 personal data enter here and nowhere else; no cloud path
                   public door:  public bill text only; ONLY_ON_DEVICE in the must-have
                                 (guarded); ONLY_IN_CLOUD added with consent at ladder step 2
    core/        bill ID format, bill-number patterns, Congress/session resolution,
                 stage rules, ledger module, shared types
    ui/          React screens: docket, bill page, ledger, settings, shared cards
  apps/
    extension/   MV3: side panel, service worker (opens panel only), full-tab pages
                 reusing packages/ui, CHROMEWEBSTORE.md
    web/         the same screens packaged for Firebase Hosting
  functions/     lookupBill, mintSignInPass (both callable, Node, secrets)
  firestore.rules
  firebase.json
```

The private door is the only place article text may enter. Its module imports no cloud model instance and exposes no way to pass one in.

### 8.2 Bill ID format

`us-{congress}-{type}-{number}` (for example `us-118-hr-2`) and `wi-{session}-{type}-{number}` (for example `wi-2025-ab-50`), lowercase, as in the PRD.

### 8.3 Where AI runs (must-have)

| Task | Where | Mode | Input |
| --- | --- | --- | --- |
| Check a bill-number candidate in context | Extension | ONLY_ON_DEVICE, private door, guarded | One or two article sentences |
| Check that an official title fits the candidate's sentences | Extension | ONLY_ON_DEVICE, private door, guarded | Article sentences plus official title |
| Two-sentence card summary | Extension | ONLY_ON_DEVICE, public door, guarded | Official summary (public) |
| Bill page plain-language summary | Extension copy and website copy | ONLY_ON_DEVICE, public door, guarded, in both copies. If the guard refuses (common on the website), the page shows the official-summary link and no AI text | Official summary (public) |

No must-have task uses PREFER_ON_DEVICE or any cloud mode. The guard sits in front of every on-device call because the SDK sends a request to the cloud when `LanguageModel` is missing, even in ONLY_ON_DEVICE mode (section 5).

### 8.4 Cloud Functions

- `lookupBill({ billId })`: fetches Congress.gov (federal) or Open States (Wisconsin), normalises to one shape (number, title, sponsor, cosponsor count, stage inputs, latest action and date, summary text, official URL, fetchedAt), caches in `bills/{billId}` for 6 hours, returns it. Keys from Secret Manager. Validates `billId` against the format before any outbound request.
- `mintSignInPass()`: returns `createCustomToken(context.auth.uid)` for a signed-in caller. Needs the Service Account Token Creator role on the function's service account.
- Both require auth. Both write nothing that identifies an article.

### 8.5 Firestore data and rules

| Path | Fields | Read | Write |
| --- | --- | --- | --- |
| `users/{uid}` | `createdAt` | owner | owner, those fields only |
| `users/{uid}/docket/{billId}` | `billId`, `savedAt`, `lastSeenActionDate`, `lastSeenActionText` | owner | owner; keys `hasOnly` those four; `billId` equals the document ID and matches the bill ID format; `savedAt == request.time` on create |
| `bills/{billId}` | cached record | any signed-in user | none (functions only) |
| everything else | — | none | none |

`rules_version = '2'`. Anonymous users count as signed in. Rules are written with the `firebase:firestore-rules-author` agent and tested, including that a docket write with an extra field (for example `articleTitle`) is refused.

### 8.6 Where this design overrides the PRD

When the two disagree, this design wins for the must-have:
- Summaries use ONLY_ON_DEVICE with the guard, not PREFER_ON_DEVICE (PRD task routing table and request path step 5).
- Docket documents hold `billId`, `savedAt`, `lastSeenActionDate`, `lastSeenActionText`. The PRD's `lastSeenAt` and `topic` are not stored (topic would be derived from article content).
- The PRD's fallback "hosted web app runs the AI calls" is not needed: test 1 passed.
- Bill-number extraction is code-first with an on-device check, not a whole-article model read (decision 002).
- No "use cloud for this article" choice exists in any state.

## 9. Left to the builder

- Exact regex patterns, prompt wording and JSON schemas (prompts live in Remote Config).
- Component choice within HeroUI v3, spacing, and the full-tab page routing inside the extension.
- Monorepo tooling (workspaces, Vite config) after reading current docs.
- How the extension's stable ID is pinned (manifest `key`) and recorded.
- Test strategy beyond the binding checks listed in section 10.

## 10. Checks that prove the must-have

1. A real article citing a current-Congress bill produces a correct card with an On-device badge; the ledger shows the rows and "Article text sent: 0".
2. The spike's article ("H.R. 2", earlier Congress) never shows the 119th Congress placeholder, and a California "AB 5" story produces no Wisconsin card.
3. A Buffalo Bills story and a profile of someone named Bill produce "No bill number found".
4. With `LanguageModel` absent (another Chromium browser), the panel refuses and shows "Sidebar needs Google Chrome", and the website's bill page shows the official-summary link; in both cases no request reaches Gemini.
5. Saving a bill writes only the four allowed fields; a write with an extra field is rejected by the rules.
6. A saved bill appears on `sidebar-law.web.app` after "Open on the web".
7. Each panel and page has loading, empty, error and success states, a single primary action, and passes a keyboard-only run.

## 11. Open items for Tarik

- Enable Blaze before the first function deploy, with a budget alert. Link: `https://console.firebase.google.com/project/gen-lang-client-0217307669/overview?purchaseBillingPlan=metered`.
- Run `npx -y firebase-tools@latest init ailogic` in `~/Projects/sidebar-spike` or the repo.
- Write the "What actually happened" lines in the decision entries under `docs/decisions/`.
