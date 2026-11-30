# Sidebar

**The law behind the news, read privately.**

Sidebar is a Chrome extension and a web app that show the legislation behind a news story. Open a story that cites a bill, click Sidebar, and a side panel shows each bill's official title, where it stands, its sponsor, its last action and a link to the official record. Save bills to a docket that tells you when they move.

The article stays on your computer unless you approve a cloud read for it. Gemini Nano reads it on the device through Firebase AI Logic; plain code looks up the official record; a privacy ledger lists every request Sidebar makes and exactly what it sent.

- Hosted web app: https://sidebar-law.web.app
- Built for the Firebase #BuildHybridAI 2026 hackathon
- Licence: Apache 2.0 (see `LICENSE`)

## What it does

| Feature | Where |
| --- | --- |
| Bill cards for a story that cites a bill number (federal and Wisconsin) | Extension side panel |
| Save to docket, with a "Changed since you last looked" strip | Panel button, docket page |
| Bill page: header, five-stage timeline, sponsors, plain-language summary | Extension page and website |
| Marks in the article: the bill numbers and named lawmakers behind the cards, underlined where the story writes them (drawn by the browser; nothing is added to the page) | News page, after Read |
| Privacy ledger: every model call and request, with what left the device | Extension page and website |
| On-device model download and status; Google Chrome detection | Panel header |
| Anonymous account, one-hour sign-in pass to the website, Google sign-in on the website | Extension and website |

Facts (status, sponsors, dates) come only from official records fetched by code: Congress.gov for federal bills, Open States for Wisconsin (its links point to the Wisconsin Legislature's own pages). Related bills for a story with no bill number are found by searching GovInfo and Congress.gov member lists (Congress) and Open States (Wisconsin). The model never supplies a fact. A bill number that does not resolve to a matching official record is dropped, never shown.

## Where Firebase AI Logic runs

Every model call goes through the Firebase AI Logic client SDK (`firebase/ai`). It is imported only in `packages/ai`.

| File | Function | Inference mode | Input | Called from |
| --- | --- | --- | --- | --- |
| `packages/ai/src/private.ts` | `checkCandidates` | `ONLY_ON_DEVICE`, one ask for every bill number in the story | The headline, the dateline and, for each bill-number match, the sentences around it (the one before, the match, the one after) | `apps/extension/src/panel/pipeline.ts` |
| `packages/ai/src/private.ts` | `checkTitleFits` | `ONLY_ON_DEVICE`, rotated vote (2–3 asks) for each bill, one bill per question | One bill's sentences plus its official titles and the start of its official summary | `apps/extension/src/panel/pipeline.ts` |
| `packages/ai/src/private.ts` | `findIssues` | `ONLY_ON_DEVICE`; returns the story's topics and the words a bill title would use, as search phrases, and up to two official Congress.gov policy areas (each exactly one of a fixed list of 32; the model cannot add its own) | The headline and the first 6,000 characters of a story with no bill number | `apps/extension/src/panel/related.ts` |
| `packages/ai/src/private.ts` | `judgeRelatedMany` | `ONLY_ON_DEVICE`, rotated vote (2–3 asks) for each list of up to four bills; at most two lists per search (eight bills) | The headline, the first 2,500 characters of the story, and for up to four bills per list the official title plus, when the bill has one, its official description (Wisconsin: the Legislature's one-line description) | `apps/extension/src/panel/related.ts` |
| `packages/ai/src/public.ts` | `summarizeOfficial` | `ONLY_ON_DEVICE` | The public official bill summary | `apps/extension/src/panel/BillCard.tsx`, `packages/ui/src/bill/SummaryBlock.tsx` |
| `packages/ai/src/public.ts` | `summarizeOfficialHybrid` | `PREFER_ON_DEVICE` (fits on the device) or `ONLY_IN_CLOUD` (too long), **only after the reader consents** | The public official bill summary, nothing else | `packages/ui/src/bill/SummaryBlock.tsx` (website and extension bill pages), `apps/extension/src/panel/BillCard.tsx` (only when the reader chose "always") |
| `packages/ai/src/consented.ts` | `cloudReader(approval)` → `checkCandidates`, `checkTitleFits` | `ONLY_IN_CLOUD`, **only with an approval created by the reader pressing "Send article text"**; one ask for every bill number, then a rotated vote (2–3 asks) covering all the story's bills in one question per round | The same inputs as the two on-device rows above, for the one article named on the consent card: first the sentences around each bill number with the headline and dateline; then, for numbers that matched an official record, those sentences again with the record's official titles and the start of its summary. The consent card says both, and each request's ledger row says what that request carried | `apps/extension/src/panel/articleWork.ts` (cloud read) |
| `packages/ai/src/consented.ts` | `cloudReader(approval)` → `findIssues`, `judgeRelatedMany` | `ONLY_IN_CLOUD`, **only with a separate approval for the related-bills step** | The same inputs as the two on-device rows above: first the headline and the first 6,000 characters; then, if the search found bills, the headline and the first 2,500 characters again with those bills' official titles and descriptions, in up to six requests (two lists of up to four bills, 2–3 asks each). The consent card says both | `apps/extension/src/panel/articleWork.ts` (cloud related search) |
| `packages/ai/src/index.ts` | `prepareModel` (`initializeDeviceModel`) | on-device download | none | Panel "Get the on-device model" button |

The prompts, answer parsing and voting for both doors live in `packages/ai/src/reader.ts`, which reaches no model: each door hands it a function that asks its own model.

Every response's `inferenceSource` is written to the privacy ledger by `packages/ai/src/run.ts`; a call that reports `in_cloud` on a private prompt stops with an error and shows up in the ledger's "Article text sent" total. An approved cloud step writes one row per call, tied together by the approval, and counts once in that total.

## Hybrid inference: routed by privacy, not just by capability

| What the model reads | Where it runs | Why |
| --- | --- | --- |
| Article text, the story's sentences, lawmaker names, every match and related-bill decision | **On the device** (`ONLY_ON_DEVICE`, guarded). **The cloud only when there is no on-device model and you approve that one step** | It reveals what you read (rule 2) |
| The **public official summary** of a bill | **Device first; the cloud only after you say yes** | Public text may use the cloud with consent (rule 3) |

The cloud step happens for two real reasons: the official summary is too long for Gemini Nano (H.R. 1's is 167,166 characters; the on-device limit is 24,000), or the browser has no Nano (the website on Safari, a phone, or Chrome before the model downloads). The bill page then asks: *"Summarize in the cloud? … Sidebar can send the public official summary of H.R. 1 — not the article you are reading — to Google's Gemini model in the cloud."* "Remember my choice" and "Keep everything on this device" are both one click. The badge says **On-device** or **Cloud** from the SDK's own `inferenceSource`, and the privacy ledger records exactly what left the device, for example `cloud | Public official summary of H.R. 1 (167166 characters)` — including requests the cloud refused.

An SDK detail that shaped this: in `@firebase/ai` 3.1.0, `PREFER_ON_DEVICE` uses the device whenever the model is available and does **not** retry in the cloud if the device call fails (the docs say it does; the code does not). Summaries over the on-device limit therefore use `ONLY_IN_CLOUD`, after consent.

Verified live on 2026-11-28: the extension's H.R. 1 page and `https://sidebar-law.web.app/bill/us-119-hr-1` both returned a Cloud-badged summary after consent.

## How Sidebar makes decisions on your device

Chrome's built-in model gives answers, not probabilities, and the same question can get a different answer on a different run. So every on-device decision that can put a bill in front of you is a **vote**:

1. The question is asked with the answer choices in one order, then again with the order rotated, so no answer wins by coming first.
2. Two agreeing answers settle it. If they disagree, a third ask breaks the tie.
3. No majority means "no": a missed card, never a wrong one.

This covers the check that an official record matches a bill number in the story, and the check that a bill is related to a story with no bill number. For related bills, code — not the model — writes every reason ("Sponsored by Rep. Bill Foster, who is named in this story"), and each card says how many checks agreed. The approach adapts the rotation idea from AnyJev's "L0" level (Nokia Applied Research) to a model that exposes no probabilities (decision 010).

Measured on the 21-story test set (`docs/qa/voting-eval.md`): **0 wrong cards** across 19 bill-number stories; 56 on-device decisions, 1 of which needed a tie-break.

Stories with no bill number send nothing until you press **Look for related bills**; with the on-device model, only a few search words and up to two policy-area names chosen on the device, plus member ID numbers, then leave it (the panel says: "It sends only a few search words and up to two policy-area names chosen on your device, plus member ID numbers for any lawmakers it recognizes — never the article."). With no on-device model, the search can run in the cloud only after its own consent prompt, asked every time; the headline and the start of the article are then sent to the cloud model as well (see the table above). You choose where the search goes: the Wisconsin Legislature, Congress, or both (both are ticked to start). Where those words go: to Sidebar's own server (`searchRelated`), which answers from its nightly index of official bill descriptions and subject headings (see "The nightly index" below) when that index is under 72 hours old, and makes no request to any other site. Only when the index is missing or older than 72 hours does it search live, sending the same words to Congress.gov / GovInfo (Congress) or Open States (Wisconsin). The privacy ledger row is written before the words leave, and says "Sidebar's server then searched Congress.gov and GovInfo" (or "Open States"); when the server answers from the index, Sidebar corrects the row to say "Sidebar's index of Congress.gov records" (or "Sidebar's index of the Wisconsin Legislature's subject index"). Any policy areas sent appear in the row as "Policy areas: …", and the footer counts them ("N policy area(s)"). If the cloud model chose the words (only after your separate approval), the consent card says: "To find this story's topic, Sidebar would send the headline and the first 6,000 characters of this article to Google's Gemini model in the cloud. A few search words, up to two policy-area names, and the ID numbers of any lawmakers it recognizes, would then go to Sidebar's server to search the official records. If that search finds bills, the headline and the first 2,500 characters are sent to the cloud model again, in up to six requests, with those bills' official titles and descriptions, so it can judge which are related. Your profile and notes stay here. Sidebar asks every time."

Sidebar drops any search phrase that has a word of the surname of a lawmaker its reading of the story finds (it over-blocks on purpose: every word of the name but a known first name); a member of Congress it recognizes is sent as a member ID instead, to the Congress search only.

## Privacy design

- **Two doors, and a third that opens only with your approval.** Article text enters Sidebar's on-device AI only through `packages/ai/src/private.ts`, which creates `ONLY_ON_DEVICE` model instances and nothing else. A test reads that file and fails if it ever mentions a cloud mode, and another checks every model it creates while running.
- **Cloud reading, asked every time.** When there is no on-device model (still downloading, not downloaded yet, the computer cannot run it, or the browser is not Google Chrome), the panel offers to read the article with the cloud model. A consent card names the article and says exactly what would be sent; nothing is stored and it is asked again for every step (reading the article, and separately looking for related bills). The only code that can send article text to the cloud is `packages/ai/src/consented.ts`, and it refuses unless it is handed an approval that the card's "Send article text" button created. An approval covers one step and a fixed number of calls, and is refused when AI mode is "On-device only". Each approved step that sends anything adds exactly one to the ledger's "Article text sent" total, however many model calls it takes, and the ledger entry states what was sent. If code finds no bill number in the article, there is nothing to send and no prompt is shown.
- **Highlights are drawn by the browser, on your screen.** After you press Read, Sidebar underlines the bill numbers and named lawmakers it used for its cards, in the article itself, using the browser's CSS Custom Highlight API (an effect that tints text without adding or changing any element on the page). Nothing is sent and no ledger row is written, because nothing leaves the computer. No button or other control is added to the page, and the page's structure is byte-for-byte the same before and after (an end-to-end test checks this). A news site's own scripts can tell that Sidebar marked text on its page, and can read which phrases were marked (the bill numbers and lawmakers Sidebar resolved). They cannot see the panel, the cards, your ledger or anything beyond their own page, and no article text leaves your computer. Each marked phrase is checked against the text the model read, and a phrase the page does not contain is simply skipped. The key to the colours is in the panel, not on the page.
- **An off switch, in each copy.** Settings has an "AI mode" control. "On-device only" turns off every cloud feature in the extension: cloud reading and cloud summaries. The website has its own AI mode and cloud consent on its Settings page (`/settings`), kept in the website's own storage; they govern the bill page's cloud summary. The two copies do not share settings (a web page cannot read an extension's storage, and syncing would carry private text), so each Settings page says which copy it changes. The website still never reads articles.
- **Your settings and personal context stay on the device.** Every setting, including the optional "Personal context" sentence, is saved in the browser's own storage in that copy only: never in the account database, never in a privacy-ledger row, never in a log. Nothing reads the personal context yet; when "What this means for you" does, only the on-device module can. A test fails if the text appears anywhere else in the code.
- **Delete everything, Export my data, Sign out.** Settings > Account and data deletes the account's saved bills, topic watches and account record, then this copy's settings and privacy ledger, then the sign-in account, and says plainly what happened if any step cannot finish. Export my data saves one JSON file (settings, docket, topic watches, privacy ledger) on your computer and sends nothing. On the website, signed-in readers can sign out from the navigation or Settings.
- **A guard before every on-device call.** In `@firebase/ai` 3.1.0, `callCloudOrDevice()` sends a request to the cloud when Chrome's `LanguageModel` object is missing, even in `ONLY_ON_DEVICE` mode. So `packages/ai/src/guard.ts` checks that `LanguageModel` exists and reports `available` before every call, and refuses otherwise. Nothing is sent.
- **Code finds bill numbers, the model judges context.** A regular expression scans the whole article for bill-number patterns; Gemini Nano reads only the sentences around each match. This keeps long articles fast and keeps the model from inventing numbers.
- **The database accepts only bill IDs, and topic watches.** `firestore.rules` lets a user save exactly four fields per bill (`billId`, `savedAt`, `lastSeenActionDate`, `lastSeenActionText`). A write with anything else, such as an article title, is refused. 26 emulator tests in `rules-test/` (counted from `rules-test/rules.test.ts`, docket and topic watches together) prove it.
- **Sharing copies text and sends nothing.** On a bill page, Share offers "Copy link to this page", "Copy context paragraph" and a citation in APA, MLA or Chicago style. The link holds only the bill number (the website address `/bill/{id}`, with no query, fragment, article address or setting). Copying makes no request, so it adds no ledger row, and nothing is posted anywhere.
- **Topic watches are the one place your interests are kept in your account, and only because you create one.** A watch is a few search phrases you typed (or the ones the panel found for a story you chose to watch), a place (Congress, Wisconsin or both) and a few bookkeeping fields, stored at `users/{uid}/topicWatches/{watchId}` with the bills it found at `.../matches/{billId}`. Nothing about the article is stored: no headline, address or text. The page says so before you create one ("Saved to your Sidebar account and checked against official records every night. Nothing about what you read is saved with them."), the panel asks first ("Sidebar will save these words to your account and check ... for new bills every night"), and the ledger row says exactly which words and place were sent. Only the `createWatch` function can create a watch, after checking the words again (no lawmaker's name, no search syntax, at most ten watches, five phrases); the `firestore.rules` let you read, pause, dismiss a match and delete, and nothing else. A scheduled function, `checkWatches` (05:30 Central, an hour after the index is built), searches Sidebar's own nightly index in memory for each unpaused watch: no model call, no request to another site, nothing from your device. That job writes no ledger row; the watch's "last checked" line is its record. Delete removes the words and every listed bill from your account, and Settings > Delete everything removes every watch with the rest of your account data (Export my data includes them). Honest limit: watches created before you sign in with Google are recreated under the Google account, but the originals stay in the old anonymous account, unreachable by you and still checked nightly, until a server cleanup exists; that cleanup is not built. 8 emulator tests in `rules-test/rules.test.ts` prove that one reader cannot read or change another's watches and that only `paused` (and, on a match, `dismissed: true`) can change. "Where Firebase AI Logic runs" is unchanged: topic watches add no model call.
- **The privacy ledger** is stored only on the device. It lists every request Sidebar's code makes. It does not list Firebase's own background traffic, such as keeping you signed in.
- **API keys** for Congress.gov (the same key serves GovInfo) and Open States live in Cloud Secret Manager and are used only by the `lookupBill` and `searchRelated` Cloud Functions. They are not in this repository or the extension.

## App Check

- Google enforces App Check for Firebase AI Logic, so every cloud model call carries an App Check token.
- **Website:** reCAPTCHA Enterprise (site key for `sidebar-law.web.app`). Verified live: the cloud summary on the website succeeded after consent.
- **Extension:** reCAPTCHA cannot load in an MV3 extension page, so the extension uses a `CustomProvider`. Its tokens come from the `issueAppCheckToken` Cloud Function, which serves signed-in users only (20 tokens per account per day, 500 per instance per day; each lasts one hour) and mints them with the Admin SDK for the extension's app ID. Verified live: the extension's cloud summary succeeded with this token.
- Honest limit: a token lasts an hour and allows any number of calls in that hour, and anonymous accounts are free to create, so the token limits do not cap cloud use. The real ceilings are the project's Gemini spending cap and Firebase AI Logic's per-user rate limit (console settings). Each token request is listed in the extension's privacy ledger ("Get an App Check token"); Firestore and server calls also request one, so the first request each hour fetches a token.
- Firestore and the data Cloud Functions are protected by Firebase Authentication and security rules; App Check enforcement on them is not switched on in this version.

## Setup for judges

You need **Google Chrome 139 or later on a desktop or laptop**. Other Chromium browsers expose the interface but not the model; Sidebar says "Sidebar needs Google Chrome" there. Nothing to build: the extension comes ready to load. The full steps are at https://sidebar-law.web.app/setup.

1. Download [`sidebar-extension-0.1.0.zip`](https://sidebar-law.web.app/download/sidebar-extension-0.1.0.zip) and unzip it.
2. In Google Chrome open `chrome://extensions`, turn on **Developer mode**, click **Load unpacked**, and choose the unzipped folder.
3. Pin **Sidebar** from the puzzle-piece menu, open a news story that cites a bill number, then click the Sidebar icon.
4. The first time, click **Get the on-device model**. Chrome downloads about 4 GB once; this took about 3 minutes plus a minute or two of preparation in our test. It needs about 22 GB free disk.
5. Click **Read this article**. Save a bill, then **Open my docket** or **Open on the web**.
6. Optional: open **Topic watches** (on the website at `/watches`, or in the extension's docket page navigation), type a few words such as `school funding, voucher`, and press **Create watch**. The page lists the bills that match now and says the words are saved with your account.

**Without the on-device model** (still downloading, or a computer that cannot run it) the panel says so and offers **Continue with cloud**. That opens a consent card, "Use the cloud for this article?", which names the article and says exactly what would be sent; nothing leaves until you press **Send article text**. This is the hybrid design working, not an error. Saving bills, the docket and the privacy ledger work the same either way.

The website's **/setup** page has the same steps with a download link (it is also linked from the landing page's install button and the navigation's "Get the extension"), and a fresh install of the extension opens its own setup page once. The website at https://sidebar-law.web.app shows the same docket after **Open on the web**. Inside the extension, summaries are always written on the device; on the website they appear only where Chrome makes the on-device model available.

**Build from source instead** (for reviewing the code; Node 22+ and pnpm 10): run `pnpm install` and `pnpm -F extension build`, then choose `apps/extension/dist` in step 2. `pnpm package:extension` builds the same zip judges download into `release/` and copies it to `apps/web/public/download/` for the website; build the site for deploy with `pnpm build:web` so the zip is in it (it refuses to pack source maps, env files, an App Check debug token or any key other than the public Firebase web config).

A bill page has four tabs. **Overview** (stage dates, the plain-language summary) and **History** (every official action, newest first) are built. **Second opinion** and **Lobbying** open, and say plainly that they are not built yet; the Overview's "Ask about this bill" and "Take action" cards say the same.

### Running locally (developers)

```bash
pnpm install
pnpm test           # unit tests
pnpm typecheck
pnpm test:rules     # Firestore rules on the emulator (needs Java 21)
pnpm test:e2e:extension  # the built extension in headless Chromium: in-article highlights
pnpm -F web dev     # website on localhost
```

For the website on localhost, App Check runs in debug mode. Put a debug token in `apps/web/.env.local` as `VITE_APPCHECK_DEBUG_TOKEN=<token>` (gitignored) and register it in the Firebase console under App Check > Apps > Manage debug tokens. Never commit a debug token.

## Built with

- **Claude Code**, with:
  - **Context7** for current library documentation before writing code against Firebase, Vitest, HeroUI, Tailwind CSS and others.
  - **Firebase agent skills** (installed by `firebase init ailogic`, listed in `skills-lock.json`): `firebase-basics`, `firebase-ai-logic-basics`, `firebase-auth-basics`, `firebase-firestore`, `firebase-hosting-basics`, `firebase-remote-config-basics`, `firestore-rules-creation`, `firebase-security-rules-auditor` and others; the `firestore-rules-author` agent wrote `firestore.rules`.
  - Chrome's **`chrome-extensions`** and **`modern-web-guidance`** skills (Chrome's "Build extensions with coding agents" guidance); the extension keeps `apps/extension/CHROMEWEBSTORE.md`.
- **Firebase**: AI Logic (hybrid inference, Gemini Nano on device), Authentication (anonymous, custom token, Google), Firestore, Cloud Functions (2nd gen, Node 22), Cloud Scheduler (runs `buildBillIndex` nightly at 04:30 America/Chicago), Remote Config, App Check (reCAPTCHA Enterprise), Hosting, Secret Manager.

| Library | Version |
| --- | --- |
| firebase (JS SDK) | 13.4.0 (`@firebase/ai` 3.1.0, `@firebase/auth` 1.13.11, `@firebase/firestore` 4.20.0, `@firebase/functions` 0.14.0, `@firebase/remote-config` 0.10.0, `@firebase/app-check` 0.13.2) |
| firebase-functions / firebase-admin | 7.4.0 / 14.5.1 |
| React / React DOM | 19.3.1 |
| HeroUI (open source) | `@heroui/react` 3.2.8, `@heroui/styles` 3.2.8 |
| Tailwind CSS | 4.3.5 (`@tailwindcss/vite` 4.3.5) |
| Vite | 8.4.0 (`@vitejs/plugin-react` 6.3.0) |
| Vitest | 5.1.2 |
| Playwright (`@playwright/test`) | 1.65.1 (the extension end-to-end tests) |
| TypeScript | 7.0.2 |
| esbuild | 0.28.2 |
| @firebase/rules-unit-testing | 6.0.0 |

### The nightly index

`buildBillIndex` (a scheduled Cloud Function, 2 GiB, 540 s limit) builds an index of official bill descriptions and subject headings each night and stores it in the Firestore collection `billIndex` (documents `us-119` and `wi-2025`, each with its bills in numbered chunks). Congress: GovInfo's bulk bill-status files (about 17,400 bills of the 119th Congress; only about a third have a Congress Research Service summary, the rest are indexed by title and subjects). Wisconsin: the Legislature's Subject Index (about 2,700 regular-session bills). `billIndex` is read and written only by Cloud Functions: no rule in `firestore.rules` matches it, so clients are refused. `searchRelated` ranks the index with BM25 (a standard way to score how well a bill's words match a search, giving more weight to rarer words) and falls back to the live search if the index is missing or older than 72 hours. The index holds public record text only.

### Known limits

- **Wisconsin's site refuses Google Cloud.** `docs.legis.wisconsin.gov` answered the nightly job's first request with HTTP 429 (too many requests) twice on 2026-11-30, while the same walk from a home computer worked. The Wisconsin index was therefore built once by hand from the owner's computer on 2026-11-30 (decision 025). The nightly job keeps failing for Wisconsin until there is a lasting fix, and the Wisconsin index stops being used 72 hours after it was built; Wisconsin searches then use the live search, as before.
- **Wisconsin special-session bills are not indexed** (30 in the May 2026 special session): Sidebar's bill IDs cannot name a special session.
- **The search words are still the main limit on what is found.** The on-device model chooses them; when its phrases do not contain the words of a bill's description, the bill is missed. Matching is by words, not meaning.

Data sources: [Congress.gov API](https://api.congress.gov/), [GovInfo API](https://api.govinfo.gov/docs/), [Open States API v3](https://docs.openstates.org/api-v3/), GovInfo bulk bill-status files (`govinfo.gov/bulkdata/BILLSTATUS`), and the Wisconsin Legislature's Subject Index (`docs.legis.wisconsin.gov/document/subjectindex`); the last two need no key.

## Repository layout

```
packages/core   bill IDs, bill-number patterns, dates, stage rules, record normalising, ledger
packages/ai     the only code that imports firebase/ai: guard, private door, public door
packages/ui     React screens shared by the extension and the website
apps/extension  MV3 side panel, docket/bill/ledger pages, CHROMEWEBSTORE.md
apps/web        the website at sidebar-law.web.app
functions       lookupBill, mintSignInPass, searchRelated, createWatch, checkWatches, issueAppCheckToken and buildBillIndex (Cloud Functions); functions/src/index builds and searches the nightly index
docs            PRD, design, decisions (docs/decisions), learning log, QA evidence, hackathon submission text (docs/submission)
```

## Submission checklist

Mirrors the checklist in `docs/PRD.md`.

| Item | Status | Evidence |
| --- | --- | --- |
| Public GitHub repo with all source and setup steps | Done | https://github.com/tmoody1973/sidebar; "Setup for judges" above |
| Open source licence visible in the repo's About section | Not checked | `LICENSE` is Apache 2.0 and in the repo; the owner must confirm on GitHub that the About box shows it |
| No production keys, secrets or personal data in the repo | Done by design | API keys live in Secret Manager (see "Privacy design"); the owner should still run a final secret scan before submitting |
| Hosted web app URL and extension install steps for judges | Done | https://sidebar-law.web.app; `docs/submission/judges-guide.md` |
| App Check enabled, debug token documented | Done | "App Check" above; `docs/submission/judges-guide.md` |
| Text description: how AI Logic is used, features, value | Drafted, not submitted | `docs/submission/devpost-description.md` |
| Note that the project was built during the submission period, and that Firebase agent skills were used with Claude Code | Drafted | Last section of `docs/submission/devpost-description.md`; "Built with" above; `skills-lock.json` |
| Demo video, 3 minutes or less, public on YouTube, in English | **Not done** | Beats in `docs/demo-notes.md` |
| Submitted on Devpost before 2:00 PM PT on Nov 30 | **Not done** | |

## Licence

Apache License 2.0. See `LICENSE`.
