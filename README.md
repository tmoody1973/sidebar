# Sidebar

**The law behind the news, read privately.**

Sidebar is a Chrome extension and a web app that show the legislation behind a news story. Open a story that cites a bill, click Sidebar, and a side panel shows each bill's official title, where it stands, its sponsor, its last action and a link to the official record. Save bills to a docket that tells you when they move.

The article never leaves your computer. Gemini Nano reads it on the device through Firebase AI Logic; plain code looks up the official record; a privacy ledger lists every request Sidebar makes and exactly what it sent.

- Hosted web app: https://sidebar-law.web.app
- Built for the Firebase #BuildHybridAI 2026 hackathon
- Licence: Apache 2.0 (see `LICENSE`)

## What it does

| Feature | Where |
| --- | --- |
| Bill cards for a story that cites a bill number (federal and Wisconsin) | Extension side panel |
| Save to docket, with a "Changed since you last looked" strip | Panel button, docket page |
| Bill page: header, five-stage timeline, sponsors, plain-language summary | Extension page and website |
| Privacy ledger: every model call and request, with what left the device | Extension page and website |
| On-device model download and status; Google Chrome detection | Panel header |
| Anonymous account, one-hour sign-in pass to the website, Google sign-in on the website | Extension and website |

Facts (status, sponsors, dates) come only from official records fetched by code: Congress.gov for federal bills, Open States for Wisconsin (its links point to the Wisconsin Legislature's own pages). The model never supplies a fact. A bill number that does not resolve to a matching official record is dropped, never shown.

## Where Firebase AI Logic runs

Every model call goes through the Firebase AI Logic client SDK (`firebase/ai`). It is imported only in `packages/ai`.

| File | Function | Inference mode | Input | Called from |
| --- | --- | --- | --- | --- |
| `packages/ai/src/private.ts` | `checkCandidate` | `ONLY_ON_DEVICE` | The headline and the sentences around a bill-number match (the one before, the match, the one after) | `apps/extension/src/panel/pipeline.ts` |
| `packages/ai/src/private.ts` | `checkTitleFit` | `ONLY_ON_DEVICE`, rotated vote (2–3 asks) | Those sentences plus the bill's official titles and the start of its official summary | `apps/extension/src/panel/pipeline.ts` |
| `packages/ai/src/private.ts` | `findIssues` | `ONLY_ON_DEVICE` | The headline and the first 6,000 characters of a story with no bill number | `apps/extension/src/panel/related.ts` |
| `packages/ai/src/private.ts` | `judgeRelated` | `ONLY_ON_DEVICE`, rotated vote (2–3 asks) | The headline, the first 2,500 characters of the story, and one official bill title | `apps/extension/src/panel/related.ts` |
| `packages/ai/src/public.ts` | `summarizeOfficial` | `ONLY_ON_DEVICE` | The public official bill summary | `apps/extension/src/panel/BillCard.tsx`, `packages/ui/src/bill/SummaryBlock.tsx` |
| `packages/ai/src/index.ts` | `prepareModel` (`initializeDeviceModel`) | on-device download | none | Panel "Get the on-device model" button |

Every response's `inferenceSource` is written to the privacy ledger by `packages/ai/src/run.ts`; a call that reports `in_cloud` on a private prompt stops with an error and shows up in the ledger's "Article text sent" total.

## Privacy design

- **Two doors.** Article text can enter Sidebar's AI only through `packages/ai/src/private.ts`, which creates `ONLY_ON_DEVICE` model instances and nothing else. A test reads that file and fails if it ever mentions a cloud mode.
- **A guard before every on-device call.** In `@firebase/ai` 3.1.0, `callCloudOrDevice()` sends a request to the cloud when Chrome's `LanguageModel` object is missing, even in `ONLY_ON_DEVICE` mode. So `packages/ai/src/guard.ts` checks that `LanguageModel` exists and reports `available` before every call, and refuses otherwise. Nothing is sent.
- **Code finds bill numbers, the model judges context.** A regular expression scans the whole article for bill-number patterns; Gemini Nano reads only the sentences around each match. This keeps long articles fast and keeps the model from inventing numbers.
- **The database accepts only bill IDs.** `firestore.rules` lets a user save exactly four fields per bill (`billId`, `savedAt`, `lastSeenActionDate`, `lastSeenActionText`). A write with anything else, such as an article title, is refused. 17 emulator tests in `rules-test/` prove it.
- **The privacy ledger** is stored only on the device. It lists every request Sidebar's code makes. It does not list Firebase's own background traffic, such as keeping you signed in.
- **API keys** for Congress.gov and Open States live in Cloud Secret Manager and are used only by the `lookupBill` Cloud Function. They are not in this repository or the extension.

## App Check

- The website registers with App Check using reCAPTCHA Enterprise (site key for `sidebar-law.web.app`). The token exchange was checked on the live site.
- Firebase's documentation says App Check is enforced for Firebase AI Logic in every project since November 2, 2026. We could not confirm that from the project's App Check API. In this version no model call goes to the cloud, so App Check enforcement is not yet doing work.
- Firestore and the two Cloud Functions are protected by Firebase Authentication and security rules. App Check enforcement on them is not switched on yet; it arrives with the extension's App Check provider when the cloud summary (with consent) is added. MV3 extension pages cannot load reCAPTCHA, so the extension will use a custom provider.

## Setup for judges

You need **Google Chrome 139 or later on a desktop or laptop**. Other Chromium browsers expose the interface but not the model; Sidebar says "Sidebar needs Google Chrome" there.

1. Build the extension (Node 22+ and pnpm 10):
   ```bash
   pnpm install
   pnpm -F extension build
   ```
2. In Google Chrome open `chrome://extensions`, turn on **Developer mode**, click **Load unpacked**, and choose `apps/extension/dist`.
3. Open a news story that cites a bill number, click the puzzle-piece icon, then **Sidebar**.
4. The first time, click **Get the on-device model**. Chrome downloads about 4 GB once; this took about 3 minutes plus a minute or two of preparation in our test. It needs about 22 GB free disk.
5. Click **Read this article**. Save a bill, then **Open my docket** or **Open on the web**.

The website at https://sidebar-law.web.app shows the same docket after **Open on the web**. Inside the extension, summaries are always written on the device; on the website they appear only where Chrome makes the on-device model available.

### Running locally (developers)

```bash
pnpm install
pnpm test           # unit tests
pnpm typecheck
pnpm test:rules     # Firestore rules on the emulator (needs Java 21)
pnpm -F web dev     # website on localhost
```

For the website on localhost, App Check runs in debug mode. Put a debug token in `apps/web/.env.local` as `VITE_APPCHECK_DEBUG_TOKEN=<token>` (gitignored) and register it in the Firebase console under App Check > Apps > Manage debug tokens. Never commit a debug token.

## Built with

- **Claude Code**, with:
  - **Context7** for current library documentation before writing code against Firebase, Vitest, HeroUI, Tailwind CSS and others.
  - **Firebase agent skills** (installed by `firebase init ailogic`, listed in `skills-lock.json`): `firebase-basics`, `firebase-ai-logic-basics`, `firebase-auth-basics`, `firebase-firestore`, `firebase-hosting-basics`, `firebase-remote-config-basics`, `firestore-rules-creation`, `firebase-security-rules-auditor` and others; the `firestore-rules-author` agent wrote `firestore.rules`.
  - Chrome's **`chrome-extensions`** and **`modern-web-guidance`** skills (Chrome's "Build extensions with coding agents" guidance); the extension keeps `apps/extension/CHROMEWEBSTORE.md`.
- **Firebase**: AI Logic (hybrid inference, Gemini Nano on device), Authentication (anonymous, custom token, Google), Firestore, Cloud Functions (2nd gen, Node 22), Remote Config, App Check (reCAPTCHA Enterprise), Hosting, Secret Manager.

| Library | Version |
| --- | --- |
| firebase (JS SDK) | 13.4.0 (`@firebase/ai` 3.1.0, `@firebase/auth` 1.13.11, `@firebase/firestore` 4.20.0, `@firebase/functions` 0.14.0, `@firebase/remote-config` 0.10.0, `@firebase/app-check` 0.13.2) |
| firebase-functions / firebase-admin | 7.4.0 / 14.5.1 |
| React / React DOM | 19.3.1 |
| HeroUI (open source) | `@heroui/react` 3.2.8, `@heroui/styles` 3.2.8 |
| Tailwind CSS | 4.3.5 (`@tailwindcss/vite` 4.3.5) |
| Vite | 8.4.0 (`@vitejs/plugin-react` 6.3.0) |
| Vitest | 5.1.2 |
| TypeScript | 7.0.2 |
| esbuild | 0.28.2 |
| @firebase/rules-unit-testing | 6.0.0 |

Data sources: [Congress.gov API](https://api.congress.gov/), [Open States API v3](https://docs.openstates.org/api-v3/).

## Repository layout

```
packages/core   bill IDs, bill-number patterns, dates, stage rules, record normalising, ledger
packages/ai     the only code that imports firebase/ai: guard, private door, public door
packages/ui     React screens shared by the extension and the website
apps/extension  MV3 side panel, docket/bill/ledger pages, CHROMEWEBSTORE.md
apps/web        the website at sidebar-law.web.app
functions       lookupBill and mintSignInPass (Cloud Functions)
docs            PRD, design, decisions (docs/decisions), learning log, QA evidence
```

## Licence

Apache License 2.0. See `LICENSE`.
