<!-- Devpost text for Sidebar. Each HTML comment names the file that backs the sentence before it. Remove the comments before pasting. -->

# Sidebar: the law behind the news, read privately

## Inspiration

A news story names a bill. Is it still alive, who wrote it, what does it say? We did not want a tool that sends every article a person reads to a server to answer that. Sidebar asks whether a model running on the reader's own computer can do the reading, so that only public records and a few search words leave it. <!-- docs/PRD.md, KICKOFF.md -->

## The problem

News stories discuss laws constantly but rarely say where a bill stands, who wrote it, or what it would do. Finding out takes several tabs and some knowledge of how Congress.gov and state legislature websites work, so most readers never check. AI assistants could do that work, but they do it by sending the page you are reading to a server, and what a person reads about politics is sensitive. <!-- docs/PRD.md "Problem and goals" -->

## Who it is for

Three readers share one product. <!-- docs/PRD.md "Users" -->

- **The engaged citizen**, who asks: I read about this. Is it real, and where does it stand? Sidebar shows the official status, sponsor and a plain-language summary beside the story. Why privacy matters to them: what you read reveals your politics.
- **The journalist**, who needs accurate context on deadline and wants to follow a beat. Sidebar gives the official record in one click and a docket that shows what moved since they last looked. Why privacy matters to them: research can tip off a story before it runs.
- **The political science student**, who ties coursework and current events to real legislation. Sidebar connects the story to the bill and its official record, and shows where the bill stands in the process. Why on-device matters to them: the reading runs on their own computer, at no cost per use.

After the hackathon, the same front door serves legislative staffers and government-affairs professionals, who already read the news all day with a bill tracker in another tab. <!-- docs/PRD.md "Professional users (after the hackathon)" -->

## What it does

Sidebar is a Chrome extension (a side panel) and a web app at https://sidebar-law.web.app. It covers bills in Congress and in the Wisconsin Legislature. Everything below works today. <!-- README.md "What it does" -->

**Reading a story**
- Press Read this article: the on-device model finds the bills the story cites, and a card shows each bill's official title, where it stands, its sponsor, its last action, the sentence from the story that names it, and a link to the official record. <!-- README.md; apps/extension/src/panel/BillCard.tsx -->
- A plain-language summary of the official summary, written on the device, with a badge that says where it ran (On-device, Cloud or Lookup). <!-- README.md "Where Firebase AI Logic runs" -->
- Long official summaries go to the cloud only after the reader says yes, and the consent card names exactly what would leave. <!-- packages/ai/src/public.ts -->
- On a computer without the on-device model, the reader can approve a cloud read of that one article; Sidebar asks every time and never saves the choice. <!-- docs/decisions/015; apps/extension/src/panel/ArticleCloudConsent.tsx -->
- Marks in the article: after Read, the bill numbers and named lawmakers behind the cards are underlined where the story writes them, drawn by the browser with nothing added to the page and nothing sent. <!-- docs/decisions/016, 026; apps/extension/src/page -->
- Copy context: a ready-to-paste paragraph with the official link. <!-- apps/extension/src/panel/BillCard.tsx -->

**Stories with no bill number**
- Look for related bills, in Wisconsin, Congress or both. The on-device model picks a few search words and official policy areas; Sidebar's server matches them against a nightly index of official bill descriptions for 17,406 federal and 2,725 Wisconsin bills; the on-device model votes on each candidate; code writes the reason shown ("Sponsored by Sen. Tom Cotton, who is named in this story"). <!-- docs/decisions/024; docs/LEARNING-LOG.md 2026-11-30 -->

**Keeping track**
- Topic watches on the web and in the extension: type a few words about an issue (or press Watch this topic under a story's related bills), and Sidebar saves them to your account, lists the bills that match now, and checks its own nightly index every night for new ones. Pause, delete and dismiss are one click; the page says the words are stored with your account. No model is called. <!-- packages/ui/src/watches; functions/src/watches; docs/decisions/050 -->
- A docket of saved bills on the web and in the extension: what changed since you last looked, search, filters by place and stage, add a bill by number, remove, download as CSV, and bills grouped by official policy area. <!-- packages/ui/src/docket -->
- A bill page with a stage timeline that explains each step, sponsor, latest action and the plain-language summary. <!-- packages/ui/src/bill -->
- Anonymous use by default; Google sign-in carries a docket to another computer. <!-- docs/decisions/021 -->

**Privacy you can check**
- A privacy ledger: every model call and every outbound request is a row that says where it ran and exactly what was sent, with totals and an export. The panel's footer sentence ("Article text sent: none") is written from those rows. <!-- packages/core/src/ledger.ts; docs/decisions/019 -->
- An On-device only mode that switches every cloud path off. <!-- apps/extension/src/panel/Settings.tsx -->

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

## What's next (designed, not built yet)

The designs cover twelve screens; these features are planned and are not in the product today. <!-- docs/PRD.md "Users"; mockups/README.md -->

- **Engaged citizen:** "What this means for you", explained against a profile that stays on the device; reading an image such as a screenshot or a campaign mailer; Take action (your legislators, contact links, a message drafted on the device); alerts when a saved bill moves; a label for news, opinion or press release.
- **Journalist:** topic watches grouped by beat; Story versus record, side by side; Who's who (each named legislator's real role on the bill); a beat board; vote tallies on the bill page.
- **Student:** full action history; jargon on hover; citations in APA, MLA and Chicago; a reading-level switch; a glossary; a shared class reading list; notes export.
- **Staffers (after the hackathon):** a member lens; clips triage on the device; a one-paragraph brief; a shared team docket; cosponsor tracking; district tags.
- **Government-affairs professionals (after the hackathon):** client folders; more states; hearing and amendment alerts; a client update export; private position notes kept on the device.
- **Across the product:** legislator record pages (a record, not a score); asking a question about a bill, with the reader's consent; the Settings and onboarding pages on the web. <!-- docs/decisions/016, 017; mockups/ -->

## Built during the submission period, with Claude Code

The repository's first commit is dated 2026-11-28. We used Claude Code with Context7 for current documentation and the Firebase agent skills (listed in `skills-lock.json`). Source: https://github.com/tmoody1973/sidebar (Apache 2.0). <!-- git log; README.md "Built with" -->
