# Sidebar PRD

Nov 27, 2026 · @Tarik Moody

## Summary

Sidebar turns any news story into a live view of the legislation behind it, without the reader's browsing leaving their laptop. It is a Chrome extension (capture) plus a web app (keep and follow), built for the Firebase #BuildHybridAI 2026 hackathon.

- **Deadline:** Nov 30, 2026, 2:00 PM PT (4:00 PM Central).
- **Prize targets:** Best Web/Chrome App ($3,000), with a shot at 2nd Runner-Up ($4,000) or higher.
- **Judging:** four equally weighted 1–5 scores: technical implementation (including hybrid inference), design, potential impact, quality of the idea.
- **One-line pitch:** "Sidebar: the law behind the news, read privately."
- **Working name:** Sidebar, with the tagline "The law behind the news, read privately." A sidebar is a private conversation at the bench, and the product lives in a side panel. Trademark, domain and Chrome Web Store checks are still to do.

## Problem and goals

News stories discuss laws constantly but rarely say where a bill stands, who wrote it, or what it does. Finding out takes several tabs and knowledge of how Congress.gov and state legislature sites work. Existing AI helpers solve this by sending the page you are reading to a server, and what a person reads about politics is sensitive.

**Goals**

1. One click on any article shows the bills behind it, with official status.
2. The article text and the reader's personal context never leave the device.
3. The web app keeps every bill and topic the reader has come across, and updates them without the reader checking.
4. Every AI output is labeled with where it ran, and every outbound request is logged for the user to see.
5. All facts (status, sponsors, dates) come from official records fetched by code. The model explains; it never supplies facts.

**Non-goals for this version**

- Verdicts on whether a story is true or false.
- Advice on how to vote, or scoring of legislators.
- Local (city and county) legislation.
- Mobile. On-device inference needs Chrome on desktop.
- Browsers other than Chrome.

## Users

Three audiences share one product; a view setting changes which panels show first.

| User | What they are trying to do | Features they rely on | Why on-device matters to them |
| --- | --- | --- | --- |
| Engaged citizen | "I read about this. Is it real, where does it stand, can I do anything?" | Status card, plain-language summary, "What this means for you", Take action | What you read reveals your politics |
| Journalist | Get accurate context on deadline and watch a beat | Topic watches, "what moved" strip, copy-ready context paragraph, Story versus record | Research can tip off a story before it runs |
| Political science student | Tie coursework and current events to real legislation and cite it | Timeline with stage explanations, jargon on hover, citations, reading level | Works offline and costs nothing per use |

**Primary user for the demo:** the engaged citizen. It is the clearest impact story. The journalist and student views each get a short beat in the video.

### Professional users (after the hackathon)

Staffers and lobbyists already read news all day with bill tracking in another tab. For them Sidebar is a faster, private front door to that work, not a replacement for paid trackers.

| User | How they would use it | Features they rely on | Gap to close first |
| --- | --- | --- | --- |
| Congressional or state legislative staffer | Scan morning clips and see which stories touch the boss's bills, committee or district; prep a one-paragraph brief | Docket filtered to the member's bills and committees, "what moved" strip, context paragraph, Who's who | Member and committee filters; shared team docket |
| Lobbyist or government-affairs staff | Watch client issues across Congress and Wisconsin; catch a new bill the day it appears in coverage; send clients a sourced update | Topic watches per client, alerts, CSV export, share links | Client folders, more states, amendment and hearing alerts |

On-device matters most to these two groups. What a lobbyist or a staffer is reading shows what a client or a member is worried about, and many offices restrict sending work material to outside AI services.

## Features by persona

Each persona's feature set, with build tier. "New" marks features added from the persona work that were not in the first draft of this PRD. Full reasoning is in [Sidebar: users and the features they need](https://claude.ai/artifact/JtbRXeKvbMNadu2peFMjfk).

### Shared core (all five personas)

| Feature | Tier |
| --- | --- |
| Bill card with status and official link | Must |
| Plain-language summary with source badge | Must |
| Docket with "changed since you last looked" | Must |
| Bill page: timeline, sponsors, action history | Must |
| Privacy ledger and on-device only mode | Must |
| Policy ideas found in stories with no bill number | Should |

### Engaged citizen

| Feature | Tier |
| --- | --- |
| What this means for you (local profile) | Should |
| Read an image (screenshot, mailer) | Should |
| Topic watches | Should |
| Take action: my legislators, contact links, draft a message on-device | Later |
| Alerts when a saved bill moves | Later |
| Piece label: news, opinion, press release | Later |

### Journalist

| Feature | Tier |
| --- | --- |
| Copy context paragraph with source link | Should |
| Topic watches by beat | Should |
| Story versus record, side by side | Later |
| Who's who: each named legislator's real role on the bill | Later |
| Beat board: docket grouped by beat with a week view (new) | Later |
| Vote tallies on the bill page (new) | Later |
| CSV export | Later |

### Political science student

| Feature | Tier |
| --- | --- |
| Stage explanations on the timeline | Must |
| Full action history | Should |
| Jargon on hover | Later |
| Citations in APA, MLA and Chicago | Later |
| Reading-level switch | Later |
| Glossary of terms looked up (new) | Later |
| Class reading list: shared read-only docket (new) | Later |
| Export notes as Markdown (new) | Later |

### Congressional or legislative staffer

| Feature | Tier |
| --- | --- |
| Member lens: filter to one member's bills, committees and district (new) | Later |
| Clips triage: rank a list of article links by relevance to the member, on-device (new) | Later |
| One-paragraph brief for the member (new) | Later |
| Shared team docket (new) | Later |
| Cosponsor tracking: who signed on or dropped off (new) | Later |
| District tag on stories and bills (new) | Later |

### Lobbyist or government-affairs staff

| Feature | Tier |
| --- | --- |
| Client folders: separate dockets and watches per client (new) | Later |
| More states beyond Wisconsin (new) | Later |
| Hearing and amendment alerts (new) | Later |
| Client update export: dated, sourced summary of changes (new) | Later |
| Private position notes per bill, stored on the device only (new) | Later |

**Scope rule:** nothing in a "Later" row is built before Monday. Staffer and lobbyist features need team accounts, which changes the privacy model; shared dockets should hold bill IDs only until that is decided.

## Competition and what is different

Showing bills next to news articles is not a new idea. The private, hybrid design and the follow-up web app are what Sidebar adds.

| Product | What it does | What it lacks |
| --- | --- | --- |
| [Modern Action](https://chromewebstore.google.com/detail/modern-action/ejpkcjkfgkjdoblpcbpclnlallelkddp) | Side panel of related bills in Congress; drafts a message to representatives | Congress only per its listing; handles website content and personal communications; no stated on-device processing; 3 users on the store listing |
| [Congress.gov browser extension](https://labs.loc.gov/work/experiments/congressdotgov-browser-extension) (Library of Congress, 2018) | Links bill citations to Congress.gov; searches highlighted text | Experimental; needs an explicit citation; no summaries, tracking or state bills |
| LegisMe for Chrome | Finds bills relevant to articles on a few supported news sites | Requires an account and its mobile app; limited site list |
| Paid trackers (Quorum, FiscalNote, Plural and similar) | Professional tracking, alerts and reporting | Start from the tracker, not the article; priced for organizations |

**Sidebar differences**

1. The article, the reader's profile and the reader's own writing are processed on the device, and the privacy ledger proves it.
2. Federal and Wisconsin legislation in one view.
3. Works on stories with no bill number, and labels matches as "related" with a reason.
4. A web app that keeps following bills and topics after the reader closes the tab.
5. Free and open source.

**Real problems it solves:** time lost moving from a story to the primary source; not knowing whether a bill in the news is alive or dead; and the privacy cost of AI reading tools. **Not yet proven:** that enough people want this to install an extension. Modern Action's three users is a warning that the idea alone does not bring an audience.

## Hybrid AI design

Gemini Nano handles anything that touches the article or the reader. Plain code fetches facts. Cloud Gemini handles only public bill text that is too long for Nano, after the user agrees.

**On-device limits to design around**

- Single-turn prompts only, no chat. Streaming is supported.
- Input: text, plus JPEG and PNG images. No audio, video or PDF.
- Structured output (JSON, enums) is supported.
- 9,216-token cap, so long articles are chunked.
- No tools on-device: no function calling, search grounding or URL context.
- Chrome 139+ on desktop, a one-time model download of several minutes, and a user click before the model initializes.

**Task routing**

| Task | Runs where | Mode | Input | Output |
| --- | --- | --- | --- | --- |
| Find bills, legislators, topic and jurisdiction in an article | Device | ONLY\_ON\_DEVICE | Article text, chunked | JSON |
| Label the piece (news, opinion, press release) | Device | ONLY\_ON\_DEVICE | Article text | Enum |
| Rank candidate bills against the article | Device | ONLY\_ON\_DEVICE | Article excerpt + bill titles | JSON with a reason per match |
| Summarize the official bill summary in plain language | Device first | PREFER\_ON\_DEVICE | Official summary (public) | Text, streamed |
| What this means for you | Device | ONLY\_ON\_DEVICE | Local profile + bill summary | Text |
| Read an image (screenshot, mailer) | Device | ONLY\_ON\_DEVICE | JPEG or PNG | JSON |
| Story versus record | Device | ONLY\_ON\_DEVICE | Article claims + official summary | JSON, shown side by side |
| Jargon on hover | Device | ONLY\_ON\_DEVICE | Term + surrounding sentence | One line |
| Draft a message to a legislator | Device | ONLY\_ON\_DEVICE | User's own words + bill | Text |
| Summarize or answer questions on full bill text | Cloud | ONLY\_IN\_CLOUD, after consent | Public bill text | Text |

**Rules**

1. Anything containing article text, the personal profile or the user's own writing uses ONLY\_ON\_DEVICE. It fails with a clear message; it never falls back to the cloud.
2. Cloud calls carry public bill text only, and only after the consent prompt (or a saved "always allow").
3. Every response's `inferenceSource` is shown as a badge and written to the privacy ledger.
4. If Nano is unavailable, the user picks between "wait for download" and "use cloud for this article". The second choice is explicit and logged.
5. Model name, prompts and the token cutoff for sending text to the cloud live in Remote Config.

## Idea-quality features

Three features use hybrid inference in ways a cloud-only product could not, and they are what the pitch leads with. "Bills next to news" already exists; these do not.

### 1. Second opinion

Nano and cloud Gemini each summarize the same official bill summary, and the bill page shows where they agree and where they differ. Hybrid becomes a cross-check, not only a fallback.

- **Input:** public text only: the official summary or abstract from Congress.gov or Open States. Never the article or the profile.
- **Flow:** (1) Nano writes a summary as three to five short claims in JSON, ONLY\_ON\_DEVICE. (2) Cloud Gemini does the same from the same text, ONLY\_IN\_CLOUD. (3) Nano compares the two claim lists and labels each claim "both agree", "only on-device" or "only cloud", as an enum. (4) The page shows agreed claims first and flags the rest "check the official text", with a link.
- **Consent:** follows the cloud consent setting. In on-device only mode the feature is hidden.
- **Ledger:** three rows per run, two on-device and one cloud, with "public bill summary" as what was sent.
- **Done when:** a disagreement on a real bill is visible on the page with both versions and a source link.
- **Tier:** Should. Small build, because it reuses the summary prompt.

### 2. Private interest profile

Nano tags every article the user runs Sidebar on with one to three topics, and the device keeps a running count. The web app suggests topic watches from it. Nothing about the profile is uploaded.

- **Flow:** (1) Topic tags come from the same extraction call that finds bills, so no extra model call. (2) Counts are stored in `chrome.storage.local`. (3) The Topic watches page reads the local counts and shows "You have read 4 stories on rent increases. Watch this topic?" (4) Only when the user accepts does a watch (keywords and jurisdiction) get written to Firestore.
- **Open States tie-in:** accepted topics map to the `subject` and `q` filters on the bills search, so a watch works in any state.
- **Settings:** on by default, with a switch to turn it off and a button to clear it. Shown in the privacy ledger as "stored on this device".
- **Done when:** after three sample articles on one topic, the suggestion appears, and Firestore holds nothing until it is accepted.
- **Tier:** Should for the suggestion; the profile view in Settings is Later.

### 3. Mailers and screenshots

Image input pointed at the political material people actually receive: campaign mailers, social posts, infographics.

- **Flow:** (1) User right-clicks an image, or drops a photo of a mailer into the side panel. JPEG and PNG only. (2) Nano returns JSON: claims made, bill numbers or policy ideas mentioned, and any legislator named, ONLY\_ON\_DEVICE. (3) Code resolves bills through the normal lookup and legislator names through the Open States people search. (4) The panel shows each claim beside the official record, side by side, with no true-or-false verdict.
- **Limits:** Nano reads printed text on images; handwriting and low-resolution photos will fail, and the panel says so.
- **Done when:** one prepared mailer image produces a correct bill card and one claim-versus-record pair.
- **Tier:** Should, with one prepared image for the demo.

**Pitch order:** second opinion, then stories with no bill number, then the privacy ledger. The basic bill card comes after.

## Chrome extension

The extension is a Manifest V3 side panel. It captures; the web app keeps.

**Main flow: story with a bill number**

1. User opens an article and clicks the Sidebar button. The side panel opens.
2. A content script collects the readable article text. Nano extracts bill numbers, legislators and jurisdiction as JSON.
3. Code fetches each bill's official record and renders a card: title, sponsor, stage, last action and date, link to the official page.
4. Nano streams a two-sentence plain-language summary into the card. The card shows an "on-device" badge.
5. User clicks "Save to docket". Only the bill ID is written to Firestore.

**Main flow: story about an issue with no bill number**

1. Nano returns topic keywords, jurisdiction and any nickname for a law.
2. Code searches for candidate bills (see Data sources).
3. Nano ranks candidates against the article and keeps up to three, each with a one-line reason.
4. The panel shows "Related bills", never "the bill". If nothing fits, it says "No pending legislation found" and offers "Watch this topic".

**Other extension features**

| Feature | What the user sees | Priority |
| --- | --- | --- |
| Bill cards | Status card per bill with source badge | Must |
| Save to docket | One click; confirms "Saved. Only the bill number was sent." | Must |
| Model status | Download progress, "ready", or "not supported on this device" | Must |
| Related bills | Up to three ranked matches with reasons | Should |
| Watch this topic | Sends topic keywords to the web app as a watch | Should |
| What this means for you | Short paragraph using the local profile | Should |
| Read this image | Right-click an image to find the bill or claim in it | Should |
| Piece label | News, opinion or press release chip at the top of the panel | Stretch |
| Story versus record | Two columns: what the article says, what the official summary says | Stretch |
| Jargon on hover | Highlight a term for a one-line explanation | Stretch |
| Who's who | Legislators named in the story with their actual role on the bill | Stretch |

**Empty and error states**

- No article text found: "Sidebar could not read this page. Select the text and try again."
- Model still downloading: progress bar plus the explicit choice to wait or use cloud for this article.
- Record lookup fails: the card shows the bill number with "Could not reach the official record. Retry."

## Web app

The web app is where saved bills and watched topics live, update and get used. It has nine areas. Each lists its features and what "done" means.

### 1. Docket (home)

Every bill the user has saved, at a glance.

- Bill rows grouped by topic: number, short title, jurisdiction, current stage, last action and date.
- "Changed since you last looked" strip at the top, listing bills whose stage or last action changed.
- Filters: jurisdiction (federal, Wisconsin), topic, stage. Sort by last action or date saved.
- Search within the docket by number or title.
- Remove a bill; add a bill manually by number.
- Empty state explains how to install the extension and save a first bill.
- **Done when:** a bill saved from the extension appears within two seconds without a refresh, and a changed bill shows in the strip after the nightly sync.

### 2. Bill page

One bill, explained and sourced.

- Header: number, official title, jurisdiction, sponsor, current stage, link to the official record.
- Plain-language summary with a reading-level switch (plain, standard, detailed). On-device first.
- Timeline: introduced, committee, floor vote, other chamber, signed or vetoed. Completed stages are filled in. Each stage has a one-line explanation of what it means.
- Full action history in a collapsible list, with dates.
- Sponsors and cosponsors with party and state, and the committee of referral, each linked.
- "What this means for you" panel, generated on-device from the local profile. Hidden until a profile exists.
- "Ask about this bill": a single question answered from the full text by the cloud model. First use shows the consent prompt.
- Source badge on every AI-written block: on-device or cloud.
- Related bills on the same topic.
- **Done when:** every fact on the page links to its official source, and no AI text appears without a badge.

### 3. Topic watches

Follow an issue without knowing a bill number.

- Create a watch from keywords, or from the extension's "Watch this topic".
- Choose jurisdiction per watch.
- A nightly job searches for new or moved bills and lists them under the watch as "new" or "moved".
- One click adds a suggested bill to the docket or dismisses it.
- Pause or delete a watch.
- **Done when:** a watch created today lists at least its current matching bills immediately, and new matches appear after the next sync.

### 4. Reading trail

Which articles led to which bills.

- A list of article titles and sites, each linked to the bills found in it.
- Stored in the browser on this device by default. A banner states this.
- Opt-in sync to the account, off by default, with a plain explanation of what would be stored.
- Delete single entries or clear everything.
- **Done when:** with sync off, Firestore holds no article titles or URLs for the user.

### 5. Privacy ledger

Proof of what left the device.

- A running log: time, task, where it ran (on-device or cloud), and for any network request, exactly what was sent.
- Totals at the top: requests on-device, requests to cloud, and "article text sent: 0".
- Filter by on-device, cloud, or data lookups.
- Export the log; clear the log.
- **Done when:** every AI call and every outbound request from the extension and web app produces a ledger row.

### 6. Export and share

Take the work somewhere else.

- Copy a context paragraph for a story: what the bill does, where it stands, with a link to the official record.
- Copy a citation in APA, MLA or Chicago style.
- Share a read-only bill card link.
- Download the docket as CSV.
- **Done when:** the copied paragraph contains only facts present in the official record.

### 7. Take action

From reading to doing.

- Set state and districts once.
- Each bill shows the user's own legislators and whether they sponsor or cosponsor it.
- Contact links to each legislator's official page.
- Wisconsin bills show committee and hearing information from the state's data.
- "Draft a message": the user's own sentences become a short note, on-device. The user copies it; Sidebar sends nothing.
- **Done when:** the draft is generated with ONLY\_ON\_DEVICE and appears in the ledger as on-device.

### 8. Onboarding and model setup

- First run explains the hybrid design in three short screens: reads on your device, looks up public records, asks before using the cloud.
- A "Download on-device model" button with progress, since the model needs a click to start.
- A hardware check with a clear message when the device is not supported, and the choice to continue in cloud-only mode.
- Link to install the extension.

### 9. Account and settings

- Works signed out with an anonymous account. Sign in with Google to sync across devices; the anonymous docket carries over.
- All settings in the next section.
- Export all data; delete account and data.

### Feature priority

| Area | By Monday | After the hackathon |
| --- | --- | --- |
| Docket | Rows, changed strip, filters | Search, manual add |
| Bill page | Header, summary, timeline, sponsors, badges | Ask about this bill, related bills |
| Topic watches | Create one watch, show current matches | Nightly new and moved |
| Reading trail | Local list | Opt-in sync |
| Privacy ledger | Full log and totals | Export |
| Export and share | Copy context paragraph | Citations, share link, CSV |
| Take action | Mock with one legislator | Districts, hearings, draft message |
| Onboarding | Model download and hardware check | Three-screen intro |
| Account | Anonymous plus Google sign-in | Export and delete |

## Sources and feeds

Users add the news sources they follow, and Sidebar scans new stories for bills and policy ideas without the user opening each one. It turns Sidebar from a tool you click into a briefing that is waiting for you.

**What the user sees**

- A Sources page in the web app: add a source by RSS feed address, or pick from a short starter list of Wisconsin and national outlets.
- A "From your sources" list on the docket: each new story with the bills or policy ideas found in it, newest first.
- A count at the top: "Scanned 42 stories today on your device. Sent: nothing."
- Filters: only stories that touch bills in my docket, or only my watched topics.
- A search box that searches the scanned stories and their matched bills, on the device.

**How it works**

1. The extension fetches each feed directly from the browser, on a schedule and when the side panel opens. No Sidebar server sees which sources a user follows.
2. For each new item, Nano reads the headline and summary (ONLY\_ON\_DEVICE) and returns bills, policy ideas and topic tags as JSON. This is the same extraction prompt the side panel uses.
3. Bill numbers and topic keywords go through the normal lookup and search, as they do for a single article.
4. Results are stored on the device with the reading trail. Saving a bill to the docket is still an explicit click.
5. Each scan is written to the privacy ledger as one row with a count.

**Decision: article text is extracted locally**

- For the page the user has open, the content script reads the article from the page itself.
- For feed items, the extension fetches the article in the user's own browser and reduces it to clean text with an open source reader library. The user's own subscriptions apply.
- No third-party extraction service is used for anything tied to a user. Sending article addresses to an outside service would reveal what a person reads and break the "nothing sent" promise.
- A hosted fetch service such as TinyFish Fetch is acceptable in two places only: building the saved test articles above, and nightly server jobs that read public government pages with no API (for example Wisconsin lobbying data or hearing schedules).
- Later option, off by default: "fetch full text using a cloud service" for sites the browser cannot read, with a ledger row each time.

**Why this is a good hybrid case**

- Volume: dozens or hundreds of items a day cost nothing on-device. The same job in the cloud has a per-item cost and sends a reading list to a server.
- Privacy: the list of sources someone follows is as revealing as what they read.
- It feeds the private interest profile and gives the staffer persona's "clips triage" a foundation.

**Limits and risks**

- Feeds carry a headline and a short summary, not the full article, so matches are weaker than on a full page. Items are labeled "from the feed summary" until the user opens the story.
- The extension needs permission for each feed's site. Ask per source when it is added, never for all sites.
- The on-device model needs an open extension page to run, so scans happen when the side panel or web app is open, not in the background. Confirm this in the Friday test.
- Not every outlet publishes a feed. Paste-a-link remains the fallback.

**Persona fit**

| Persona | Use |
| --- | --- |
| Engaged citizen | Local paper and one national source, checked each morning |
| Journalist | Competitors and wire feeds for the beat |
| Student | Course reading list feeds |
| Staffer | The office's clips sources, filtered to the member's bills |
| Lobbyist | Trade publications per client |

**Done when:** adding one feed produces a list of its ten newest stories with matches, the ledger shows one on-device scan row, and nothing about the feed is stored in Firestore.

**Tier:** Later. A stretch version for the demo is one hard-coded feed scanned on open, to show the "42 stories, nothing sent" line with real numbers. Build it only if the five must-have items are finished by Sunday noon.

## Lobbying panel

A bill page panel titled "Who reported lobbying on this bill", for federal bills, built from official Lobbying Disclosure Act filings at LDA.gov. It lists facts from filings and draws no conclusions.

**What the user sees**

- A list of rows: client, lobbying firm (registrant), filing period, issue area, and a link to the filing document.
- A count at the top: "14 organizations reported lobbying on H.R. 1234 in Q3 2026".
- The amount on each row, labeled "total reported for the quarter, all issues". A filing's amount covers everything that client paid that firm in the quarter, not this bill alone, so it is never summed per bill.
- A short cloud-written overview of who is lobbying ("mostly insurers and patient groups"), with the cloud badge and consent.
- A fixed note: "Filings show who reported lobbying on a bill. They do not show a position for or against, or any effect on votes."

**How the data works**

| Item | Detail |
| --- | --- |
| Source | LDA.gov REST API v1, the successor to lda.senate.gov, which was scheduled to close after June 30, 2026 |
| Auth | Free key; header `Authorization: Token <key>` |
| Rate limit | 120 requests a minute with a key, 15 without |
| Endpoint | `GET /filings/`, 25 results per page |
| Filters seen in the published spec | `filing_year`, `filing_period`, `filing_type`, `issue_code`, `client_name`, `registrant_name`, `lobbyist_name`, `dt_posted` |
| Fields used | `client.name`, `registrant.name`, `income` or `expenses`, `filing_period_display`, `filing_document_url`, and per activity: `general_issue_code_display`, `description`, `government_entities` |
| Where the bill appears | In each activity's free-text `description`, for example "H.R. 1234, Insulin Price Cap Act" |

**Matching a bill to filings**

1. A nightly Cloud Function runs for bills in any user's docket, not on page load.
2. It maps the bill's policy area to one or two LDA issue codes (health bills to the health and pharmacy codes), then pages through that quarter's filings for those codes.
3. Code, not a model, tests each activity description against patterns for the bill number (`H.R. 1234`, `HR 1234`, `H.R.1234`, `S. 456`) and the bill's short title.
4. Matches are limited to filing years inside the bill's Congress, because bill numbers repeat every two years.
5. Matched rows are stored in Firestore under `bills/{billId}/lobbying` with the filing ID and fetch date.
6. If the official API offers a text filter on specific lobbying issues, use it and skip step 2. The published spec I read does not list one; confirm with curl.

**Hybrid routing**

- Fetching and matching: code in a Cloud Function. No model.
- Overview of many filings: cloud Gemini, because the combined text exceeds Nano's limit and all of it is public.
- "What this means for you" stays on-device and does not read lobbying data.

**Known gaps**

- Filers describe bills inconsistently, and some name only an issue. Matching will miss some filings; the panel says "filings that name this bill" and not "everyone lobbying".
- Filings are quarterly, so the panel can be up to a quarter behind.
- Federal only. Wisconsin lobbying is reported to the state Ethics Commission, which is a separate source to research later.
- No campaign finance data. Linking donations to a bill would imply cause that the data cannot support.

**Done when:** two demo bills show at least three matched filings each, every row opens its filing document, and no amount is presented as spending on the bill.

**Tier:** Should, precomputed for the demo bills only. The nightly job for all docket bills is Later.

## Legislator record

A page for each legislator that shows what they have introduced and how far each bill got, as counts with context. It is a record, not a score: Sidebar does not rank, grade or rate legislators, and that stays a non-goal.

**Why a record and not a score**

- How far a bill gets depends mostly on which party holds the majority, so a score built on progress would rank one party above the other.
- Passing bills is one part of the job. Committee work, amendments and constituent services do not show up in bill counts.
- A single number is a verdict, and Sidebar's trust depends on showing records without verdicts.

**What the user sees**

- Header: name, chamber, district, party, committees, and a link to the official page.
- Bills introduced this session, as counts by stage: introduced, in committee, passed one chamber, passed both, signed.
- The topics those bills cover, as a short list with counts.
- How many of the bills have at least one cosponsor from another party.
- Context beside every count: whether the legislator's party holds the majority in that chamber, and the chamber's median for the same count.
- The list of bills itself, each linking to its bill page.
- A fixed note: "Counts describe activity, not quality. Bills from the majority party advance more often."

**The on-device part: "Your issues in this record"**

- Nano reads the legislator's bill titles and topics against the private interest profile and writes one or two sentences: "Of the 12 bills your representative introduced, 3 touch issues you follow: rent increases and insulin prices."
- Mode: ONLY\_ON\_DEVICE. The record is public; the interest profile is not, so the comparison never leaves the device.
- Hidden when the interest profile is off or empty.

**Data**

| Need | Source | Note |
| --- | --- | --- |
| State legislators and their bills | Open States `/people` and `/bills` with the `sponsor` filter and `include=sponsorships,actions` | Stage is derived from actions by code |
| Members of Congress and their bills | Congress.gov member and sponsored-legislation data | Confirm the endpoint with curl; not yet checked |
| Majority status and chamber medians | Computed nightly from the same data | Stored in Firestore under `legislators/{id}` |

**Wording rules**

- Counts and plain verbs only: "introduced", "passed the Assembly". No "effective", "productive", "successful" or "failed".
- No sorting of legislators by any count, and no comparison of two legislators side by side.
- The same layout and the same fields for every legislator, in the same order.
- Party is shown as a word, never as a colour.

**Done when:** one Wisconsin legislator and one member of Congress each have a record page whose counts match a hand count from the official site, and the on-device sentence appears only when an interest profile exists.

**Tier:** Later. Build order if time allows before Monday:

1. One line on the existing Who's who card: "Sponsor of 4 bills this session; 1 has passed the House." About an hour, and only after every must-have item works.
2. The full record page for the two demo legislators.
3. "Your issues in this record", which depends on the private interest profile being built.

## Settings

Defaults favor privacy: nothing runs until clicked, and the cloud is asked for each time.

| Group | Setting | Options | Default |
| --- | --- | --- | --- |
| Privacy and AI | AI mode | On-device only · On-device first, cloud for long bills | On-device first |
| Privacy and AI | Cloud consent | Ask every time · Always allow · Never | Ask every time |
| Privacy and AI | Reading trail | This device only · Sync to account | This device only |
| Privacy and AI | Privacy ledger retention | 7 days · 30 days · Until cleared | 30 days |
| About you | Personal context | Free text, stored on this device only | Empty |
| About you | Location | State, congressional district, state districts | Not set |
| About you | View | Citizen · Journalist · Student | Citizen |
| About you | Reading level | Plain · Standard · Detailed | Standard |
| Behavior | When to run | Only when clicked · Automatically on approved sites | Only when clicked |
| Behavior | Approved sites | List the user edits | Empty |
| Behavior | Alerts | Off · Weekly digest · When a watched bill moves | Off |
| Model | On-device model | Download, status, storage used | Not downloaded |
| Account | Sign-in | Anonymous · Google | Anonymous |
| Account | Your data | Export · Delete everything | n/a |

Personal context and the reading trail are stored in the browser's local storage, not Firestore. Location and view sync with the account. The "on-device only" mode disables every cloud call and hides "Ask about this bill".

## UX standards

These rules apply to every screen in the extension and the web app. A screen is not done until it meets them.

### 1. Value in one click

- The first run produces a bill card before any setup. The model download starts in the background; "about you" is offered after the first result.
- While the model works, show a skeleton card within 200 ms and stream the summary as it is written.
- Saving is optimistic: the button changes to "Saved" at once and rolls back with a message if the write fails.

### 2. Every panel has four states

| State | What it shows |
| --- | --- |
| Loading | Skeleton in the shape of the final content, plus one line saying what is happening ("Reading this article on your device") |
| Empty | What this area is for and the one action that fills it |
| Error | What failed in plain words, what was not affected, and a Retry button |
| Success | The content |

Product-specific states that must be designed:

| Situation | Message | Action offered |
| --- | --- | --- |
| Model still downloading | "The on-device model is downloading (62%)." | Wait, or use the cloud for this article |
| Device not supported | "This computer cannot run the on-device model." | Continue with cloud, with consent |
| No bills found | "No pending legislation found for this story." | Watch this topic |
| Record lookup failed | "Could not reach the official record. Your article was not sent anywhere." | Retry |
| Offline | "You are offline. Sidebar can still read this article." | Show on-device results; queue lookups |
| Page has no readable text | "Sidebar could not read this page." | Select text and try again |

### 3. One main action per screen

- Each screen and each card has one primary button. Everything else is secondary or inside a menu.
- The bill page uses tabs: Overview, Second opinion, Lobbying, History. Overview holds the timeline, summary and "What this means for you".
- The bill page header shows "Official record" and one Share menu (copy context paragraph, copy citation, share card).
- The side panel is 400 px wide: one primary button per card, and "What this means for you" is collapsed until opened.

### 4. Trust without noise

- One source badge per card or panel: On-device, Cloud or Lookup. Never more than one badge for the same content.
- Colour never carries meaning alone. Every badge has a word; stage and status use text as well as colour.
- Every fact has a link to its official source beside it.
- AI wording stays careful: "related because", "check the official text". Never "this bill will" or "this is false".
- The cloud consent prompt states what is sent, what is not, and offers "remember my choice".

### 5. Plain and neutral language

- Interface words a general reader knows: "Where it stands", "Sent from this page", "Who reported lobbying".
- No adjectives about bills, no party colours, and the same layout for every bill and legislator.
- Sentence case everywhere. Buttons say what happens: "Save to docket", "Send bill text".
- Dates are written out ("Nov 19, 2026"); bill numbers follow the official form.

### 6. Accessibility and consistency

- Use HeroUI components as they come, for keyboard support, focus handling and screen reader labels. No clickable `div`s.
- Text contrast at least 4.5 to 1; controls at least 44 px tall; visible focus rings.
- One theme, one spacing scale (4 px steps), one card style and one type scale across extension and web app.
- Respect the reduced-motion setting; streaming text does not animate when it is on.
- Web app pages work at phone width: the sidebar stacks, tables scroll inside their box.

### 7. Test before recording

- On Sunday, three people who have not seen the product each try one task: "Find out where the bill in this story stands." Watch without helping.
- Fix only the places where two or more of them hesitate.
- Record their time to answer; the number goes in the submission as evidence.

**Done when:** each of the five must-have screens has all four states, passes a keyboard-only run, and has one primary action.

## Data sources

Four public sources cover lookup by number and search by topic. All need a curl test before build starts.

| Need | Source | Access | Notes | Fallback |
| --- | --- | --- | --- | --- |
| Federal bill by number: status, sponsors, actions, summaries | [Congress.gov API](https://github.com/LibraryOfCongress/api.congress.gov) | Free api.data.gov key | No keyword search; lists by Congress and type, filters by date | Cached JSON for demo bills |
| Federal bill search by keyword | [GovInfo Search Service](https://www.govinfo.gov/features/search-service-overview) | POST to `api.govinfo.gov/search`, same key type | Supports field operators such as collection and congress | LegiScan, or the local index |
| Wisconsin bill, legislator, committee | [Wisconsin Legislature documents](https://docs.legis.wisconsin.gov/help/machine-readable-data) | Append `.json` to any docs page; no key | Structure can change without notice | Cached JSON |
| Search across Congress and Wisconsin | [LegiScan API](https://legiscan.com/legiscan/features) | Free key | Full-text `getSearch`; LegiScan's page says 10,000 queries a month, other guides say 30,000 | GovInfo for federal only |
| Local index for private search | Built nightly from Congress.gov | Cloud Function to Firestore | Number, title, policy area, latest action; searched on the device | GovInfo search |

**Added sources: Open States and LDA.gov**

| Need | Source | Access | Notes | Fallback |
| --- | --- | --- | --- | --- |
| State bill search and detail, any state | [Open States API v3](https://docs.openstates.org/api-v3/) | Free key in `X-API-KEY`; base `https://v3.openstates.org` | `/bills` needs a jurisdiction or a full-text `q`; filters for session, subject, sponsor and dates; `include` adds sponsorships, actions, votes, versions and abstracts | LegiScan |
| Who represents an address | Open States `/people.geo` | Same key | Looks up state legislators and members of Congress by latitude and longitude | Manual district entry |
| Hearings | Open States `/events` | Same key | Marked experimental; some states have no data | Wisconsin `.json` pages |
| Federal lobbying filings | [LDA.gov API](https://lda.gov/api/) | Free key; `Authorization: Token <key>` | See the Lobbying panel section | Precomputed rows for demo bills |

**What Open States changes**

- It becomes the state search source in place of LegiScan: one schema for all 50 states, DC and Puerto Rico, and its bulk data is dedicated to the public domain.
- Wisconsin `.json` pages stay as the official link on each card.
- `include=votes` supplies vote tallies for the journalist persona; `include=abstracts` supplies the public text that Second opinion needs for state bills.
- `/people.geo` powers "my legislators" in Take action without the user knowing their districts. The location lookup sends coordinates to Open States, so it runs only when the user asks and is logged in the ledger.
- The `subject` filter and `q` let a topic watch run in any state, which is the first step toward the lobbyist persona's "more states".
- Limits to confirm with a real key: the free tier is reported at about 30 requests a minute by a third party, and Open States publishes no official numbers. Cache results in Firestore.
- Federal coverage in Open States is experimental, so Congress.gov and GovInfo stay the federal sources.

**Search plan:** ship GovInfo search first because it is one request. If time allows, switch to the local index so that not even topic keywords leave the device.

**Keys:** API keys stay in a Cloud Function, never in the extension or the repo. The rules forbid production keys in the submission.

## Architecture and Firebase stack

Everything runs on Firebase so the repository shows the supporting products the judges score.

| Piece | Choice | Job |
| --- | --- | --- |
| Extension | Manifest V3, side panel, content script, TypeScript + Vite, HeroUI components in the panel | Read the page, run Nano, render cards |
| Web app | React 19 + Vite + Tailwind CSS v4 with open source HeroUI v3, on Firebase Hosting | Docket, bill pages, watches, ledger, settings |
| AI | Firebase AI Logic JS SDK 12.5 or later | Hybrid inference; `inferenceSource` on every response |
| On-device model | Gemini Nano through Chrome's Prompt API | Extraction, ranking, short summaries, image reading |
| Cloud model | Default `gemini-3.5-flash-lite` for short tasks and a Gemini 4 model for long bills (see Cloud models); names set in Remote Config | Long bill text only |
| Database | Firestore | Docket, watches, bill cache, bill index |
| Sign-in | Firebase Authentication: anonymous, upgrade to Google | Sync across devices; required for authenticated-users mode |
| Config | Remote Config | Model name, prompts, cloud token cutoff, feature flags |
| Protection | App Check: reCAPTCHA Enterprise on the web app, debug token in the extension | Required by the rules |
| Server code | Cloud Functions | Proxy to data APIs (hides keys), nightly sync, watch matching |
| Local storage | `chrome.storage.local` and IndexedDB | Personal context, reading trail, privacy ledger |

**Cloud models**

All cloud calls go through the Firebase AI Logic SDK. Model names live in Remote Config so they can change without a release.

| Cloud job | Model | Billing | Why |
| --- | --- | --- | --- |
| Short summaries and cloud fallback from hybrid | `gemini-3.5-flash-lite` (SDK default) | Not required | Fast and enough for a paragraph |
| Ask about this bill, Second opinion, lobbying overview | `gemini-4-hydrogen` | Not required | Newer family; first choice for long public text |
| The same three jobs, if Hydrogen's answers are weak | `gemini-4-neon` | Required (Blaze plan) | Stronger reasoning on long legal text; reported 1 million-token context |

- Gemini 4 Neon launched on November 18, 2026 and is listed for Firebase AI Logic as `gemini-4-neon`.
- Decide between Hydrogen and Neon by running both on one long bill and comparing answers against the text. Not yet tested.
- If Blaze is turned on for Neon, set a budget alert and a per-user rate limit first. Judges use the hosted link on this account.
- Confirm that the chosen model works as the cloud side of a hybrid model instance. If it does not, use it only for the ONLY\_IN\_CLOUD calls and keep the default for hybrid fallback.
- Reported Neon pricing of $3 and $15 per million tokens comes from a third party; check Google's pricing page.
- The on-device model is unchanged: Gemini Nano in Chrome.

**UI: open source HeroUI v3 (Pro optional)**

The whole product is built on the open source HeroUI v3 library (Apache 2.0, React Aria, Tailwind CSS v4). The web app and the side panel share one theme so both read as one product. All UI stays in the side panel for this version; nothing is injected into news pages (superseded by decision 016: highlights only, no controls).

| Screen | HeroUI building blocks |
| --- | --- |
| App shell | Hand-built sidebar in Tailwind (Sidebar and Navbar are Pro only), HeroUI buttons and links |
| Docket | Table with sorting and filters, chips for stage and jurisdiction, search input, alert for the "changed" strip |
| Bill page | Cards, tabs or button group for reading level, progress or stepper for the timeline, accordion for action history, textarea |
| Topic watches | Form inputs, select, cards, chips for New and Moved |
| Privacy ledger | Four stat cards built from Card (KPI cards are Pro only), Table, chips for On-device, Cloud and Lookup |
| Settings | Switches, radio groups, select, textarea, progress for model download, modal for delete |
| Cloud consent | Modal in the web app; inline alert card in the side panel |
| Side panel | Cards, chips, buttons, skeleton while Nano runs, toast for "Saved" |

**Build notes and the Pro option**

- Start the project on React 19 and Tailwind CSS v4; HeroUI v3 requires both.
- v3 is a rewrite of v2 with compound components (`Table.Row`, `Tabs.Panel`). Use the v3 docs or the HeroUI MCP server with Claude Code; v2 snippets will not work.
- The open source library is Apache 2.0, the licence the hackathon prefers, so the public repo needs no extra notice.
- HeroUI Pro is optional and not needed for Monday. Its [licence](https://heroui.pro/license) allows open source end products, but Pro code cannot be relicensed, and a private Pro package would stop judges building from the repo. If Pro is added later, keep it to copied-in components with a NOTICE file.
- This is a reading of the published terms, not legal advice.

**Request path for one article**

1. Content script sends article text to the side panel.
2. Side panel calls Nano (ONLY\_ON\_DEVICE) for entities as JSON.
3. Side panel calls the Cloud Function `lookupBill` with a bill ID, or `searchBills` with keywords.
4. The function returns the official record, cached in Firestore for 6 hours.
5. Side panel calls Nano (PREFER\_ON\_DEVICE) to summarize the official summary.
6. Each step writes a row to the local privacy ledger.

**Firestore data model**

| Collection | Key fields | Who can read and write |
| --- | --- | --- |
| `users/{uid}` | view, location, alert setting, createdAt | Owner only |
| `users/{uid}/docket/{billId}` | billId, savedAt, lastSeenAt, topic | Owner only |
| `users/{uid}/watches/{watchId}` | keywords, jurisdiction, paused, lastRunAt | Owner only |
| `users/{uid}/watches/{watchId}/matches/{billId}` | status (new, moved), foundAt, dismissed | Owner reads; functions write |
| `bills/{billId}` | jurisdiction, number, title, sponsor, stage, lastAction, lastActionDate, summary, sourceUrl, fetchedAt | Anyone signed in reads; functions write |
| `billIndex/{congress}` | Compact list of number, title, policy area | Anyone signed in reads; functions write |

Bill IDs follow one format: `us-119-hr-1234` for federal and `wi-2025-ab-50` for Wisconsin.

**Rules for the model layer**

- All prompts request structured output with a schema, and code validates it before use.
- Bill numbers the model returns are checked against a pattern and then against the official source. A number that does not resolve is dropped, never shown.
- Prompts that include article text are built in one module that can only call the ONLY\_ON\_DEVICE model instance.

## Build tooling and documentation rules

These are instructions for Claude Code and any other coding agent working on Sidebar. Several libraries here changed in 2026, so code written from memory will be wrong.

**Rule 1: use the Context7 skill for all documentation**

- Before writing or changing code against any library, fetch its current documentation with the Context7 skill. Do not rely on remembered APIs.
- This applies to every library in the stack, and above all to these:

| Library | Why current docs matter |
| --- | --- |
| Firebase AI Logic (`firebase/ai`) | Hybrid inference modes, `inferenceSource`, model names and App Check enforcement are recent |
| Firebase App Check, Remote Config, Firestore, Authentication, Cloud Functions | Setup and rules syntax must match the installed SDK version |
| Chrome extensions (Manifest V3) and the Prompt API | Side panel, permissions and on-device model availability change between Chrome versions |
| HeroUI v3 | A rewrite of v2 with compound components; v2 snippets do not work |
| Tailwind CSS v4 | Configuration moved to CSS; v3 config files are wrong |
| React 19 and Vite | Build and entry-point setup for both the web app and the extension |

- If Context7 has no entry for something (Open States, LDA.gov, Congress.gov, GovInfo, the Wisconsin Legislature pages), read the official documentation page and confirm the endpoint with a real request before writing code against it.
- When documentation and this PRD disagree on an API name or parameter, the documentation wins. Note the difference in the pull request.
- Record the SDK and library versions used in the README.

**Rule 2: use the Firebase agent skills**

- Install the [Firebase agent skills](https://firebase.google.com/docs/ai-assistance/agent-skills) in Claude Code before starting, and use them for project setup, AI Logic, App Check, Remote Config, Firestore rules, Authentication, Hosting and Functions.
- The hackathon strongly encourages them, so the submission description and README state that they were used and for which parts.
- Use the Firebase skills for how to set something up, and Context7 for the exact current API of the SDK being called.

**Rule 3: other agent tooling**

- HeroUI publishes an MCP server and agent skills for v3; use them for component code.
- Every model call goes through the Firebase AI Logic SDK. No other Gemini SDK and no direct HTTP calls to Gemini, including in Cloud Functions.

**Done when:** the README has a "Built with" section naming Context7, the Firebase agent skills and the library versions, and a "Where Firebase AI Logic runs" table listing each file, function and inference mode.

## Scope by Monday

Three build days. The bill-number path, the docket and the privacy ledger are the submission; everything else is added only when those work.

| Tier | Items |
| --- | --- |
| Must | Side panel with bill cards for stories that cite a bill; save to docket; web app docket and bill page (header, summary, timeline, sponsors); source badges; privacy ledger; model download and status; App Check; anonymous and Google sign-in; Remote Config for model name and prompts; hosted URL; open source license |
| Should | Related bills for stories with no bill number; one working topic watch; "What this means for you"; read an image; consent prompt before a cloud call; copy context paragraph; Second opinion; private interest profile suggestion; lobbying panel precomputed for two demo bills; Open States for state search |
| Mock or cut | Take action (static example), citations, share links, CSV, alerts, reading-level switch beyond the summary, view switch, Story versus record, jargon on hover, professional features |

**Day by day**

| Day | Goal | Proof it is done |
| --- | --- | --- |
| Friday | De-risk: Nano running inside an extension side panel through the AI Logic SDK; curl Congress.gov, GovInfo search and one Wisconsin `.json` page; Firebase project with App Check, Auth, Firestore, Remote Config; install Firebase agent skills in Claude Code | A side panel prints entities as JSON from a real article with `inferenceSource` ON\_DEVICE |
| Saturday | Bill-number path end to end: extract, lookup function, card, summary, save; docket and bill page | A bill saved from an article appears in the hosted web app |
| Sunday | Privacy ledger; related bills and topic watch; "What this means for you"; image reading; consent prompt; design pass | Five pre-tested articles all produce correct cards |
| Monday before noon Central | Record the video; README with setup and a per-requirement checklist; write the description; submit by 2:00 PM Central to leave a buffer | Submission confirmed on Devpost |

**Fallback if Nano will not run in the side panel:** move the AI calls into the hosted web app and have the extension send the page text to it through a local message, keeping the on-device guarantee.

## Test sources and test plan

Twenty real articles from the sources below decide whether Sidebar is ready to record. The goal is zero wrong matches; a miss is acceptable, a wrong bill is not.

**How to run it**

1. Pick about 20 articles: five each from the first four groups, plus the break-it cases.
2. Before running Sidebar, write the right answer by hand: which bills or policy ideas, and the current stage.
3. Run Sidebar and mark each one Correct, Missed or Wrong.
4. Fix prompts or matching until Wrong is zero, then choose the five demo articles from those that pass every time.
5. Save the article text for each as a fixture so the same inputs can be rerun after every prompt change.

RSS availability and paywalls for these outlets are not verified; check each when adding it.

### Test sources

| Group | Source | What it tests | Article used | Expected | Result |
| --- | --- | --- | --- | --- | --- |
| Wisconsin statehouse | Wisconsin Examiner | Bill-number path on state bills |  |  |  |
| Wisconsin statehouse | WisPolitics | Several bills in one story |  |  |  |
| Wisconsin statehouse | Wisconsin Watch | Long articles and chunking |  |  |  |
| Wisconsin statehouse | Wisconsin Public Radio | Bills described without a number |  |  |  |
| Wisconsin statehouse | The Wheeler Report | Press release label |  |  |  |
| Wisconsin statehouse | Cap Times, Wisconsin State Journal | Opinion label |  |  |  |
| Milwaukee and local | Milwaukee Journal Sentinel | Paywall and "could not read this page" |  |  |  |
| Milwaukee and local | Urban Milwaukee | Policy ideas with no state bill cited |  |  |  |
| Milwaukee and local | Milwaukee Neighborhood News Service | "What this means for you" on community stories |  |  |  |
| Milwaukee and local | Radio Milwaukee news stories | Real reporters testing on their own copy |  |  |  |
| National politics | The Hill | Federal lookup with explicit numbers |  |  |  |
| National politics | Roll Call | Sponsor names and Who's who |  |  |  |
| National politics | Politico | Bill nicknames |  |  |  |
| National politics | AP, NPR politics | Related-bill ranking with few numbers |  |  |  |
| National politics | Punchbowl News | Fragmentary newsletter text |  |  |  |
| Issue and explainer | Stateline | Several states in one story |  |  |  |
| Issue and explainer | KFF Health News | One topic in depth |  |  |  |
| Issue and explainer | ProPublica | Very long pieces |  |  |  |
| Issue and explainer | The 19th, Chalkbeat | Topic tags for the interest profile |  |  |  |
| Official pages | Congress.gov bill page | Ground truth for federal cards |  |  |  |
| Official pages | docs.legis.wisconsin.gov bill page | Ground truth for Wisconsin cards |  |  |  |
| Official pages | A member's press release page | Label and neutral wording on one-sided text |  |  |  |
| Images | Screenshot of a legislator's social post | Image input, bill found |  |  |  |
| Images | Advocacy infographic (JPEG or PNG) | Claims pulled from an image |  |  |  |
| Images | Photographed mailer, one sharp and one blurry | Image quality limits |  |  |  |

### Break-it cases

| Case | Correct behavior | Result |
| --- | --- | --- |
| Buffalo Bills game story | No bills found |  |
| Profile of a person named Bill | No bills found |  |
| Story citing a bill from a previous Congress | Shows the right Congress or flags the mismatch |  |
| Another state's "SB 50" or "AB 1" | Does not match Wisconsin's bill |  |
| Story about a law already signed | Timeline shows it as enacted |  |
| Spanish-language news story | Works, or says clearly that it cannot |  |
| Recipe or sports page | Nothing found, no invented topics |  |
| Page that is mostly video | "Sidebar could not read this page" |  |

### Starter list for the feeds feature

The stretch version of Sources and feeds uses one feed from this list. The full feature offers the Wisconsin statehouse and national politics groups as a starter list, once each feed address is confirmed.

## Demo video script

Three minutes maximum; judges watch only the first three. The first 40 seconds must show the product working.

| Time | On screen | Voiceover |
| --- | --- | --- |
| 0:00–0:15 | A news article about a bill | "This story mentions a bill. Is it alive? Who wrote it? Finding out takes four tabs." |
| 0:15–0:40 | Click Sidebar; card appears with status and summary; "on-device" badge | "One click. Gemini Nano read this article on my laptop. The article never left it." |
| 0:40–1:00 | Turn Wi-Fi off; run extraction on a second article | "Offline, it still finds the bills. That is Firebase AI Logic in on-device mode." |
| 1:00–1:25 | An issue story with no bill number; three related bills with reasons | "Most stories never cite a bill number. Nano finds the topic, code searches public records, Nano ranks the matches." |
| 1:25–1:45 | Right-click a screenshot of a social post; bill found. Then "What this means for you" | "It reads images too. And it explains a bill against a profile that exists only on this device." |
| 1:45–2:05 | "Ask about this bill"; consent prompt; cloud badge | "A 300-page bill is too long for Nano. Sidebar asks first, then sends only the public bill text to Gemini in the cloud." |
| 2:05–2:30 | Web app: docket, changed strip, a topic watch, bill timeline | "Everything I save lives here and updates itself." |
| 2:30–2:50 | Privacy ledger with totals: "article text sent: 0" | "Every request is logged. Here is exactly what left my laptop." |
| 2:50–3:00 | Architecture slide: AI Logic, App Check, Remote Config, Firestore, Auth | "Built on Firebase AI Logic hybrid inference. Sidebar: the law behind the news, read privately." |

**Recording rules**

- Pre-download the model and pre-test every article used.
- Cache the official records for the demo bills so a slow API cannot spoil a take.
- Show the real `inferenceSource` badge; do not fake it.

## Risks, open questions and submission checklist

**Risks**

| Risk | Likelihood | Effect | Response |
| --- | --- | --- | --- |
| Nano does not run in an extension side panel through the SDK (the docs do not mention extensions) | Medium | Blocks the core design | Test first on Friday; fallback is the hosted web app running the AI calls |
| Nano matches the wrong bill on a political story | Medium | Damages trust; worst failure for this product | Validate every number against official records; label topic matches "related" with a reason; never show an unresolved number |
| The idea is not new (Modern Action, the Library of Congress extension) | Certain | Lower idea-quality score if pitched as "bills next to news" | Pitch the private hybrid design, the ledger and the web app, not the concept |
| Judges' machines lack Nano | Medium | They see cloud fallback only | Video shows on-device clearly; hosted app explains the fallback on screen |
| App Check inside an extension | Medium | Calls rejected | Debug token in the extension, which the rules accept; reCAPTCHA Enterprise on the web app |
| Data API slow or down during recording | Low | Spoiled demo | Cache demo bills in Firestore |

**Open questions**

- Does one submission covering a web app and an extension count once under "Web (Chrome)"? Ask in the hackathon Discord.
- Is Wisconsin between sessions until January 2027? If so, the Wisconsin demo uses 2025 session bills and says so.
- Which LegiScan free quota is current: 10,000 or 30,000 queries a month?
- Is the name Sidebar free to use (trademark, domain, Chrome Web Store)? It is a common word, so always pair it with the tagline.

* Does the LDA.gov filings endpoint accept a text filter on specific lobbying issues? The published spec I read lists only year, period, type, issue code and names. One curl settles it and decides how the lobbying match runs.
* What are Open States' real free-tier limits per minute and per day? Check with a key before relying on it for watches.
* The "Should" tier has grown. If Saturday ends without the bill-number path working end to end, cut the lobbying panel and the interest profile first, and keep Second opinion.

- Stretch order once all must-have items work and are polished: Second opinion, one mailer image, one precomputed lobbying bill, the one-feed scan, then the legislator line on Who's who. Stop adding features at Sunday noon regardless.

**Submission checklist**

- [ ] Firebase AI Logic imported and called at runtime in the repo
- [ ] App Check enabled (debug token documented for judges)
- [ ] Public GitHub repo with all source and setup steps
- [ ] Open source license visible in the repo's About section (Apache 2.0 preferred)
- [ ] No production keys, secrets or personal data in the repo
- [ ] Hosted web app URL and extension install steps for judges
- [ ] Demo video, 3 minutes or less, public on YouTube, in English
- [ ] Text description: how AI Logic is used, features, value
- [ ] Note that the project was built during the submission period, and that Firebase agent skills were used with Claude Code
- [ ] Submitted on Devpost before 2:00 PM PT on Nov 30

## Sources

- [#BuildHybridAI 2026 on Devpost](https://firebasehybridaihackathon.devpost.com/), [rules](https://firebasehybridaihackathon.devpost.com/rules) and [resources](https://firebasehybridaihackathon.devpost.com/resources)
- [Firebase AI Logic hybrid inference on web: get started](https://firebase.google.com/docs/ai-logic/hybrid/web/get-started) and [configuration options](https://firebase.google.com/docs/ai-logic/hybrid/web/configuration-options)
- [Hybrid AI prompting with Firebase AI Logic (Chrome)](https://developer.chrome.com/docs/ai/firebase-ai-logic)
- [Firebase AI Logic production checklist](https://firebase.google.com/docs/ai-logic/production-checklist)
- [GovInfo API Search Service overview](https://www.govinfo.gov/features/search-service-overview)
- [Wisconsin Legislature machine-readable data](https://docs.legis.wisconsin.gov/help/machine-readable-data)
- [LegiScan API](https://legiscan.com/legiscan/features)
- [Modern Action on the Chrome Web Store](https://chromewebstore.google.com/detail/modern-action/ejpkcjkfgkjdoblpcbpclnlallelkddp)
- [Congress.gov browser extension, LC Labs](https://labs.loc.gov/work/experiments/congressdotgov-browser-extension)

* [Open States API v3 overview](https://docs.openstates.org/api-v3/) and a [third-party guide to its endpoints](https://www.vaquill.ai/blog/open-states-api-guide-state-legislature-data)
* [LDA.gov API](https://lda.gov/api/), its [terms of service](https://lda.senate.gov/api/tos) (rate limits, move to LDA.gov) and a [published copy of its filings spec](https://apis.io/apis/us-senate/us-senate-filings-api/)
* [HeroUI v3 release notes](https://heroui.com/docs/react/releases/v3-0-0) and the [HeroUI Pro licence](https://heroui.pro/license)

- [Firebase AI Logic supported models](https://firebase.google.com/docs/ai-logic/models) and Google's [Gemini 4 Neon announcement](https://blog.google/innovation-and-ai/models-and-research/gemini-models/introducing-gemini-4-neon/)

Congress.gov API limits and the paid trackers' features are from general knowledge, not checked today.
