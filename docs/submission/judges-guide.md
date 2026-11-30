# Sidebar: guide for judges

Sidebar shows the legislation behind a news story, read privately. Hosted site: https://sidebar-law.web.app (landing page at `/`, app at `/docket`). Source: https://github.com/tmoody1973/sidebar (Apache 2.0).

## What you will see, with and without Gemini Nano

| Your computer | What the panel does |
| --- | --- |
| **No on-device model** (still downloading, not downloaded, computer cannot run it, or not Google Chrome) | Instead of a result, the panel shows "Use cloud for this article" and, after you press it, a consent card that names the article and says what would be sent. Press "Send article text" and the cloud model (`ONLY_IN_CLOUD`) reads it. The card is asked again for every step, and each approved step is a row in the privacy ledger. This is the hybrid design working, not an error. |
| **Gemini Nano available** | "Read this article" runs on the device (`ONLY_ON_DEVICE`). The badge says On-device and "Article text sent" stays at none. |

The table of every model call, file and inference mode is in the README, "Where Firebase AI Logic runs". <!-- README.md -->

## Load the extension (no build; the model download is the slow part)

Full steps: https://sidebar-law.web.app/setup

1. Use **Google Chrome 139 or later** on a desktop or laptop. Other Chromium browsers say "Sidebar needs Google Chrome". <!-- apps/extension/public/manifest.json -->
2. Download [`sidebar-extension-0.1.0.zip`](https://sidebar-law.web.app/download/sidebar-extension-0.1.0.zip) and unzip it. <!-- pnpm package:extension -->
3. Open `chrome://extensions`, turn on Developer mode, click **Load unpacked**, choose the unzipped folder.
4. Pin **Sidebar** from the puzzle-piece menu, open a news story, then click the Sidebar icon.
5. Optional, for the on-device path: click **Get the on-device model**. Chrome downloads about 4 GB once (about 3 minutes plus a minute or two of preparation in our test) and needs about 22 GB of free disk. <!-- README.md "Setup for judges" -->

Without the model, the panel says "This computer cannot run the on-device model" (or that it is still downloading) and offers **Continue with cloud**, which opens the consent card described above. Nothing is sent until you press "Send article text". A fresh install was checked this way on 2026-11-30 in a clean browser profile: anonymous sign-in, the App Check token, the empty docket, adding and removing S. 1837, and "Open on the web" all worked. <!-- docs/qa/2026-11-30/judge-install-*.png -->

Reviewing the code? Build it instead: Node 22+ and pnpm 10, `pnpm install`, `pnpm -F extension build`, then choose `apps/extension/dist` in step 3.

The website needs no install.

## Try these stories

URLs and expected results are from `docs/qa/article-tests.md` and `docs/qa/voting-eval.md`. Pages and Chrome's model can change, so a result may differ.

1. **Roll Call, bill number written "S 1837"**: https://rollcall.com/2026/11/17/senators-still-see-ndaa-as-chance-for-online-safety-legislation. Expect one card, S. 1837 (the DEFIANCE Act), shown as passed the Senate. Other bills the story names only by description should give no card.
2. **Roll Call, no bill number**: https://rollcall.com/2026/11/06/foster-bill-would-bolster-tech-use-to-monitor-ai-financial-risks. Expect "No bill number found in this story" and nothing sent. Press **Look for related bills**: in our run, H.R. 10230 appeared labelled "Same subject area", with a reason written by code and "2 of 2 checks agreed". The story's own bill is not yet in the official records. Search phrases are chosen by the model, so a run can find different bills.
3. **The cloud step on the website**: https://sidebar-law.web.app/bill/us-119-hr-1. H.R. 1's official summary is 167,166 characters, too long for Nano's 24,000. The page asks before sending the public summary to Gemini in the cloud; after you agree, it shows a Cloud badge. Chrome without Nano also gets this prompt.
4. **A Wisconsin story**: https://wisconsinexaminer.com/2026/01/21/assembly-passes-gop-bill-to-regulate-data-centers-in-wisconsin/. Expect AB 840 and AB 722.
5. **No card is correct**: a recipe page gives "no bill cards, nothing sent".

## Where to see the privacy ledger

In the panel, press **View privacy ledger**. It lists every model call and outbound request with what was sent, and counts "Article text sent". The website has its own at https://sidebar-law.web.app/ledger; it covers the website only. <!-- apps/web/src/App.tsx, packages/ui/src/landing/copy.ts -->

## App Check and the debug token

Google enforces App Check on Firebase AI Logic. On the hosted site and the downloaded (or self-built) extension you need **no debug token**: the site uses reCAPTCHA Enterprise, and the extension gets a short-lived token from the `issueAppCheckToken` function after anonymous sign-in. A debug token is needed only to run the website on localhost: put `VITE_APPCHECK_DEBUG_TOKEN=<token>` in `apps/web/.env.local` and register the token in the Firebase console under App Check, Manage debug tokens. Never commit one. <!-- README.md "App Check" -->

## Known limits

Chrome's model can miss bills (in one Wisconsin story it found 2 of 5). The Wisconsin index was built once by hand on 2026-11-30 and is used for 72 hours; after that Wisconsin related searches use the live search. <!-- docs/qa/voting-eval.md; docs/decisions/025 -->
