<!-- Devpost text for Sidebar. Each HTML comment names the file that backs the sentence before it. Remove the comments before pasting. -->

# Sidebar: the law behind the news, read privately

## Inspiration

A news story names a bill. Is it still alive, who wrote it, what does it say? We did not want a tool that sends every article a person reads to a server to answer that. Sidebar asks whether a model running on the reader's own computer can do the reading, so that only public records and a few search words leave it. <!-- docs/PRD.md, KICKOFF.md -->

## What it does

Sidebar is a Chrome extension (a side panel) and a web app at https://sidebar-law.web.app. The reader opens a story and presses Read this article. For each bill the story cites, Sidebar shows the official title, where the bill stands, its sponsor, its last action and a link to the official record. It covers federal bills and Wisconsin bills. <!-- README.md "What it does" -->

For a story with no bill number, the reader can press Look for related bills. Each bill shown comes with a reason written by code from checkable facts ("Sponsored by Rep. Bill Foster, who is named in this story"), not by the model. <!-- docs/qa/voting-eval.md -->

Bills can be saved to a docket that shows what changed since the reader last looked. Every model call and every outbound request is a row in a privacy ledger that says exactly what was sent. <!-- README.md "What it does" -->

## How we built it

**Firebase AI Logic, routed by privacy.** Every model call goes through the Firebase AI Logic client SDK, in one package (`packages/ai`). The inference mode depends on what the model reads: <!-- README.md "Where Firebase AI Logic runs" -->

- **ONLY_ON_DEVICE:** anything that contains article text: finding which bill numbers are real bills, checking that an official record fits the story, choosing search words, judging related bills. A guard checks that Chrome's model is available before each call and refuses otherwise, so a private prompt cannot fall through to the cloud. <!-- README.md "Privacy design" -->
- **PREFER_ON_DEVICE:** the public official summary of a bill, when it fits the device limit, after the reader agrees to cloud use.
- **ONLY_IN_CLOUD:** the same public summary when it is too long for Gemini Nano (H.R. 1's is 167,166 characters; the device limit is 24,000), and reading an article on a computer with no on-device model. Each needs a consent card that says what will be sent, and is written to the ledger. <!-- README.md "Hybrid inference" -->

The reader's own article text can reach the cloud only through that approved step, asked every time and never saved as "always allow". <!-- CLAUDE.md rules 2 and 3; docs/decisions/015 -->

The model never supplies a fact. Status, sponsors and dates come from official records (Congress.gov, Open States) fetched by code, and a bill number that does not resolve is dropped. Because Chrome's model gives answers, not probabilities, each decision that can show a bill is a vote with the answer order rotated; no majority means no card. <!-- README.md "How Sidebar makes decisions on your device"; docs/decisions/010 -->

**Other Firebase products.** App Check protects model calls (reCAPTCHA Enterprise on the web; a custom provider in the extension, where reCAPTCHA cannot load). Authentication gives anonymous accounts, Google sign-in and a one-hour pass from the extension to the site. Firestore holds the docket under rules that accept only a bill ID and four fields. Remote Config holds prompts and model names. Cloud Functions hold the API keys and run lookups and search. Hosting serves the site. <!-- README.md "Built with", "App Check"; firestore.rules; apps/extension/src/firebase.ts -->

**The nightly index.** A scheduled Cloud Function builds an index of official bill descriptions and subject headings: about 17,400 bills of the 119th Congress and about 2,700 Wisconsin bills. Related-bill search ranks it with BM25, a word-matching score that favours rarer words. <!-- README.md "The nightly index"; docs/decisions/024, 025 -->

## Challenges we ran into

- **A small on-device model.** It sees limited text, so it reads only the headline and the sentences around each bill number, and its answers vary between runs, which is why decisions are votes. Across the 21-story test set it showed no wrong card in 56 decisions, with 1 tie-break. It missed bills: in one Wisconsin story it found 2 of 5. <!-- docs/qa/voting-eval.md -->
- **The documented fallback did not exist.** In the SDK version we use, PREFER_ON_DEVICE does not retry in the cloud when the device call fails, so long summaries use ONLY_IN_CLOUD after consent. <!-- docs/LEARNING-LOG.md 2026-11-28 -->
- **Wisconsin refused Google Cloud.** The Legislature's site answered the nightly job's first request with HTTP 429 twice on 2026-11-30. The Wisconsin index was built once by hand and stops being used after 72 hours; the nightly job still fails for Wisconsin. <!-- docs/decisions/025 -->
- **Overlapping index pages.** Each subject-index page repeats the end of the previous one, which filed 825 of 2,725 bills under a wrong heading until we read each line's own path. <!-- docs/LEARNING-LOG.md 2026-11-30 -->
- **Keeping the model away from facts.** Asking about three bills in one question made the model call an unrelated bill a match, so the last check stays one bill per question. <!-- docs/LEARNING-LOG.md 2026-11-29 -->

## Accomplishments

The test set produced no wrong card. Related-bill reasons come from code, not the model. <!-- docs/qa/voting-eval.md; README.md -->

## What we learned

Choose the inference mode by what the model reads, not by what it can do. Read the SDK's code before trusting a documented fallback. <!-- docs/LEARNING-LOG.md -->

## What's next (not built)

Topic watches (the page says "not built yet"), legislator records, client folders, image input, asking a question about a bill, and more states than Wisconsin. <!-- packages/ui/src/shell/PlannedPage.tsx; docs/users-and-features.txt; docs/PRD.md -->

## Built during the submission period, with Claude Code

The repository's first commit is dated 2026-11-28. We used Claude Code with Context7 for current documentation and the Firebase agent skills (listed in `skills-lock.json`). Source: https://github.com/tmoody1973/sidebar (Apache 2.0). <!-- git log; README.md "Built with" -->
