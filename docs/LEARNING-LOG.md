# Learning log

Dated entries. Each answers: what we expected, what happened, what we now believe. Claude drafts the facts; Tarik writes the retros.

## 2026-11-28 — The on-device model only arrives through Google Chrome

- **Expected:** Any Chromium-based browser would run Chrome's built-in AI, since they share the same base.
- **Happened:** In another Chromium-based browser the model interface existed but reported "unavailable" ("GPU blocked", no model to download). In Google Chrome 158 on the same Mac it reported "downloadable", downloaded about 4 GB in about 3 minutes, and ran.
- **Now believe:** The interface comes with Chromium; the model comes only with Google Chrome. Sidebar must detect this and say "Sidebar needs Google Chrome" instead of failing quietly.

## 2026-11-28 — "On-device only" in the SDK is not a guarantee by itself

- **Expected:** Setting the Firebase SDK to "only on device" would make it impossible for a request to reach the cloud.
- **Happened:** Reading the SDK's code (version 3.1.0) showed that if Chrome's model interface is missing, the SDK sends the request to the cloud before it checks the "only on device" setting. A researcher found it in the code; Claude confirmed it in the installed files. It was not triggered in a live run.
- **Now believe:** The privacy promise has to be enforced by Sidebar's own code, with a check before every private call, not delegated to a setting.

## 2026-11-28 — A bill number alone does not identify a bill

- **Expected:** "H.R. 2" in an article could be looked up directly.
- **Happened:** The model correctly found "H.R. 2" in a real article, but in the current Congress H.R. 2 is an empty placeholder ("Reserved for the Speaker"). The article meant an earlier Congress's bill.
- **Now believe:** Every match needs its Congress or session worked out and a check that the record fits the article, or the card is not shown.

## 2026-11-28 — The first on-device read was slow

- **Expected:** A guess of "a few seconds" for the on-device model to read an article.
- **Happened:** 22 seconds to read 12,000 characters, and only 12,000 of the article's 30,000 characters fit.
- **Now believe:** Plain code should do the pattern-matching and the model should judge short snippets, which led to decision 002.

**In my words:**

## 2026-11-28 — One answer from the on-device model is not a decision

- **Expected:** Asking Gemini Nano once whether a bill matches a story would be enough, as long as the question was clear.
- **Happened:** In real Chrome the same question on the same story gave different answers on different runs (Wisconsin AB 722 was found in 2 of 3 runs; one prompt wording got 4 of 6 right). Asked to rank related bills and explain why in one go, it picked a loosely related bill and wrote a reason the bill did not support.
- **Now believe:** A decision that puts a bill in front of a reader should be asked more than once, with the answer order rotated, and disagreement should cost a card instead of creating one. The model should only choose; code should write anything the reader is told about the bill (decision 010).

**In my words:**

## 2026-11-28 — The SDK's hybrid mode does not do what its docs say on failure

- **Expected:** Firebase's docs say `PREFER_ON_DEVICE` tries the device and, if the on-device model cannot answer, retries in the cloud.
- **Happened:** In the installed `@firebase/ai` 3.1.0, `PREFER_ON_DEVICE` checks only whether the on-device model is available; if a device call then fails (for example, text too long), it throws and never tries the cloud. Separately, the first live cloud call was refused because the project's Gemini prepaid credit had run out — and the refused request, which had already sent 167 KB of public text, wrote no ledger row until that was fixed.
- **Now believe:** Read the SDK's code before trusting a documented fallback; choose the cloud mode explicitly when the device cannot do the job; and log every outbound request at the moment it is sent, not when it succeeds.

**In my words:**


## 2026-11-29 — "The code is slow" was the computer running out of memory

- **Expected:** Reads taking 28–98 seconds meant something in Sidebar's code was slow, and a few timing marks (stopwatch entries around each step) would point at it.
- **Happened:** The marks showed every on-device answer taking 6–11 seconds. On the same Mac, freshly restarted, the same answers took about 1.4 seconds and whole reads took 5.7–8.7 seconds. The Mac had 75 MB of free memory and had pushed Chrome's model out to disk.
- **Now believe:** Measure the machine before blaming the code, and time on-device AI on a machine in the state a real reader would have. The timing marks stay in the product because they made this visible.

**In my words:**

## 2026-11-29 — Two Firebase libraries waited on each other for 30 seconds

- **Expected:** The occasional "Sign in first" error and 30-second stall were a one-off after installing the extension.
- **Happened:** Sidebar's App Check step (the proof that a request comes from Sidebar) asked Firebase's sign-in library for a token. When that token had expired, the sign-in library first asked App Check for its own proof, while App Check was still waiting on us. Each waited for the other until a 30-second timeout, and the request then left with no proof and was refused.
- **Now believe:** A step that one library calls must not call back into a library that depends on it. Sidebar now refreshes the sign-in token directly (57 ms), and every such request has a time limit.

**In my words:**

## 2026-11-29 — One invisible field changed the on-device model's answers

- **Expected:** The answer format handed to the on-device model (the list of allowed answers) only limits what it can say, not what it decides.
- **Happened:** The Firebase SDK adds a field, "nullable": false, to every part of that format. With it, Chrome's model read a Wisconsin bill as a U.S. bill 6 times out of 6. Without it, same question, same text, it answered Wisconsin 6 times out of 6.
- **Now believe:** With a small on-device model, the answer format is part of the question. Capture exactly what reaches the model and change one thing at a time before blaming the prompt.

**In my words:**

## 2026-11-29 — Asking about several bills at once made the model agree with itself

- **Expected:** Putting every bill in one question would be as accurate as one question per bill and much faster, as it had been for ranking related bills.
- **Happened:** For the check that decides whether a bill card is shown, the combined question answered "fits" for all three bills in a story, including an unrelated drug-pricing act that shared a bill number. Asked alone, that pairing was "does not fit" 3 times out of 3. The fast version showed a wrong card; only running the full set of 25 test reads caught it.
- **Now believe:** Batch questions only where a wrong answer cannot reach the reader by itself. The last check before a card stays one bill per question, even though a five-bill story then takes about 25 seconds, and every speed-up gets the full test set before it ships.

**In my words:**

## 2026-11-29 — Chrome quietly replaced our font inside the extension

- **Expected:** Bundling the design's typefaces and naming them in the stylesheet would make the panel use them, as it does on the website.
- **Happened:** Headings changed; body text stayed in the computer's system font. Chrome adds its own small stylesheet to every extension page, setting the body's font, and that beat our setting, which sat one level higher on the page. Every automated test passed, because tests do not run inside a real extension page. Only measuring the live panel showed it.
- **Now believe:** An extension page is not a web page with a different address. Anything visual gets checked in the real panel, by reading what the browser actually computed, before it is called done.

**In my words:**

## 2026-11-29 — The design's words promised something the code did not do

- **Expected:** Copying the designs' wording exactly was the safe part of matching a screen.
- **Happened:** The offline card says "Status lookups will run when you reconnect." We copied the sentence; nothing in the panel listened for the network coming back, so it stayed on "You are offline" for good. In the same pass, the footer said "topic keywords only" while the search was also sending lawmaker ID numbers. Both were found by doing what the words said in a real browser and watching.
- **Now believe:** Every sentence on a screen is a claim to test, not decoration. For each one that describes behaviour or what was sent, perform it and compare. Where the words and the product disagree, change the product to match, or change the words to stay true.

**In my words:**

## 2026-11-29 — "Sign in with Google" was never signing anyone in

- **Expected:** The Google button on the website signed a reader in to their account. It had worked when tested, so sign-in was treated as done.
- **Happened:** It worked once and then failed for good. The button attached the Google account to the temporary account each browser session starts with, and a Google account can be attached only once. The first test passed because it was the first time. My first guess at the cause was wrong: I suspected a key restriction I had tested earlier that day, and the settings showed it had never been applied. The browser console showed security warnings that looked like the cause and were noise. What settled it was the list of accounts: one Google account attached the day before, and a brand-new temporary account created the minute the sign-in failed.
- **Now believe:** "It worked when I tried it" proves the first time only. Anything about accounts gets tried a second time, from a clean browser, before it counts as working. And when something breaks, check the suspect against the facts before fixing it: the first two explanations here were both wrong, and both were cheap to rule out.

**In my words:**

## 2026-11-29 — The consent card asked about one article and could have sent another

- **Expected:** A consent card that says exactly what will be sent, plus code that refuses to send without the reader's click, would make cloud reading safe.
- **Happened:** Both parts worked, and the result was still wrong. The page was read when the reader pressed Send, not when the card appeared. The side panel stays open while you switch tabs, so a reader could open the card on a news story, switch to another tab, press Send, and have the other tab's text sent under a consent that said "this article". Neither the builder nor I saw it. An independent reviewer found it by asking one plain question: which page is read, and when?
- **Now believe:** Consent has to be tied to the exact thing it describes at the moment it is shown. The card now reads the page when it opens, shows that page's headline, and can only ever send that page. Checked in a real browser by changing the tab between opening the card and pressing Send.

**In my words:**

## 2026-11-29 — Four rounds of fixes on one sentence

- **Expected:** Keeping the "what was sent" line truthful was a matter of fixing each case a reviewer found.
- **Happened:** Three rounds in a row, every fix closed its cases and the next review found another button or failure where a card or the footer could say less than had actually been sent. One fix even made a nearby case worse. The cause was the design, not the care taken: each path through the panel recorded what it sent by hand at the end, so every new path was a new chance to forget.
- **Now believe:** When the same kind of bug comes back a third time, stop fixing instances and change the mechanism. The panel now has one doorway that every piece of work for an article must pass through, and it records what was sent on the way out, whether the work succeeded, failed or stopped halfway. Where it cannot be sure, the screen makes no claim. The fourth review, on the new mechanism, found no way through.

**In my words:**

## 2026-11-29 — The answer key had gaps

- **Expected:** The cloud model would be safe to ship if, on 25 test stories, it showed no bill card that the on-device model did not show.
- **Happened:** It showed three extra cards. By the rule as written, that was a failure. Checking each against the story's own sentence and the official record, all three were right: the story named the bill by number and the record matched its sponsor, title or date. The on-device model had been missing them. Two of the three were bills I had called correct that morning and then withdrawn, because I had no evidence at the time.
- **Now believe:** A baseline is a record of what one system did, not of what is true. A test that compares against it measures sameness, which is only useful if you then look at every difference. Extra results get checked against the source, one by one, before being called wrong or right.

**In my words:**

## 2026-11-30 — Finding more of the right bills also found more of the wrong ones

- **Expected:** Related bills were being missed because the search was too strict, so loosening it would simply find more of the right ones. The model's judging step would keep the wrong ones off the screen.
- **Happened:** Both halves came true at once. On eleven real stories with no bill number, the data-center story that had found nothing now showed the two Wisconsin data-center bills, and a FISA story went from no match to three on-point bills. But nine clearly unrelated bills were also shown across two runs. The state budget bill is so large that every search phrase finds it, and the model would wave it through as "same broad area". One shared word was enough for a bill on interest rates for late taxes to appear on a story about a utility rate increase. A rule tested against the recorded results, then built, removed those: a "same subject area" bill now needs a second tie that code can check. Run again with the rule, the nine became one (a student-loan bill that shared the words "financial institutions" with a story about AI and financial risk), and the data-center bills stayed.
- **Now believe:** A filter that looks crude may be the only thing holding back a flood. Before removing one, write down what it was stopping, and measure on real inputs what comes through without it. And the model's weakest "yes" should never be the only thing between a search hit and the reader.

**In my words:**

## 2026-11-30 — The warning was already written in the code

- **Expected:** Searching each phrase separately was a pure improvement, so the plan sent all five Wisconsin searches at the same moment.
- **Happened:** A reviewer reading a different file found a note left the day before: the Wisconsin source had refused requests when five went out in quick succession. The plan would have triggered exactly that, and a refused phrase would have silently dropped out of the search. Fixing it (one request at a time) created the next problem: five slow requests in a row could take 75 seconds, and the server stops a request at 60. That needed a time budget. Then a second reviewer noticed that a search cut short by the budget could still end in "no bill matches", as if it had finished.
- **Now believe:** Comments that record a past failure are part of the design brief; read them before planning, not after. And each fix to a timing problem moves the problem somewhere else, so follow it until the reader-facing sentence is true in every case: here, "no bill matches" may only be said when every phrase was actually searched.

**In my words:**

## 2026-11-30 — A promise about names took six rounds to keep

- **Expected:** "No lawmaker's surname is sent as a search word" was one filter, already written.
- **Happened:** Each review found a name form the filter missed: a hyphenated surname, "Jr.", a title before the name, a party tag after it, "of Illinois", surname first, a possessive, two people in one string, a comma list, a nickname in brackets, a two-word surname. One fix (dropping "Rep.") opened a hole of its own. The filter ended up blocking every word of a name (of two letters or more) except a first name it recognizes, and the README sentence had to be rewritten twice to say what the code really guarantees, including that it depends on the model noticing the lawmaker at all.
- **Now believe:** A privacy promise about free text cannot be kept by listing the forms you thought of. Choose the rule that fails in the safe direction (here, blocking too much) and state the promise in the narrow form the code can actually keep.

**In my words:**

## 2026-11-30 — Related bills from a nightly index

- **Expected:** Four code reviews per task, plus a whole-branch review, would catch what mattered, and the plan's ranking rule would work. The index would build in the cloud the first time.
- **Happened:** The reviews were useful, but the real data caught what they did not, because the controller ran the code on the real files before and after each review. H.R. 1 was titled "FEHB Protection Act of 2025": the parser took the first "short title" it saw, which belonged to one section of the bill; every bill has a "display title" field, which is the name Congress.gov shows. The Wisconsin subject-index pages overlap (each page repeats the end of the one before), so reading by position put 825 of 2,725 bills under at least one wrong heading; each line carries its own path, and resolving by path gave zero wrong. Special-session bills looked like regular bills and were mislabelled until skipped. 371 of 5,528 federal descriptions opened with the bill's own title. The planned ranking rule let the Wisconsin budget bill, filed under very many headings, take a top slot in 5 of 10 stories; a rarity-weighted score (BM25) fixed that without a special case and put 12 hand-found bills in the judged lists against 7 (14 of 80 with the final code). Then the final review reproduced wrong cards on real phrases ("Interest Rates on Late Taxes Act", "School Freedom Act of 2026" via "state taxes") because a matched heading and a shared title word were the same fact counted twice. At deploy, the federal index built in four minutes, but Wisconsin's site refused Google Cloud's requests (HTTP 429, twice), so the Wisconsin index was built once from Tarik's computer (decision 025).
- **Now believe:** Run the code on the real files before trusting a review, and again after. A parser that returns no errors can still be wrong on every record, because "no nulls" and "correct" are different checks; compare against a count worked out another way. A rule that lets a card through needs two independent facts, and a fact derived from the other is not one. And a data source that works from your laptop can refuse your cloud: test the real scheduled run early, not at deploy.
- Chrome measurement on the eleven test stories (on-device model, 2026-11-30 09:18 CST, both indexes live), against the same run with the live search that morning: cards shown 22 (was 18); cards that are on the hand-built list of known related bills 4 (was 4); stories with no card 2 (was 3); median time per story 34 s (was 30 s). Reading every card: 21 of 22 are on the story's topic; one is weak ("Financial Reporting Threshold Modernization Act" for a story about AI financial risk, shown on two generic shared words from two different search phrases). The data-center story found its two bills in the morning run and none in this one: the on-device model chose different search phrases ("grid expansion" rather than "data center"), so phrase choice, not the search, still decides most misses. Raw results: .superpowers/sdd/2026-11-30-related-bills-two-places/out-related-device-3.rows.json (not committed).

**In my words:**

## 2026-11-30 — The History tab needed no new backend

- **Expected:** A full action history would need a new request to Congress.gov and a redeploy of the cloud functions.
- **Happened:** Reading the lookup code first showed it already asked Congress.gov for 250 actions and kept every Wisconsin action, so the stored bill record already held the history. The real mess was in the data, not the plumbing: Congress.gov lists newest first, Open States oldest first, the same action can appear twice under two source codes, and some actions have no date. Building the stage dates on the same per-action rule as the stage label meant the timeline and the label cannot disagree. A style check on the citations found that APA 7 and Chicago give no pattern for a state bill, and the Chicago manual sits behind a login.
- **Now believe:** Read what the stored record carries before planning a backend change. And when two parts of a page show the same fact (a stage and its date), derive both from one rule.

## 2026-11-30 — Hand the page words, not positions

- **Expected:** Because the model had read the article, Sidebar could tell the page exactly where each bill number sat, and the highlight could point there.
- **Happened:** The model never read the live page. It read a cleaned copy (menus and footers removed, a blank line added after every block), so a position in that copy points at nothing in the real page. Passing positions was a dead end. What works is passing the words: the panel sends each phrase as the story wrote it, after checking the phrase really is in the text the model read, and a small script re-finds it in the live page, one block at a time so a number never matches across two paragraphs. A real browser test also showed something the docs did not say: marks set from the extension's isolated world paint fine, but the page's own scripts can see the highlight list.
- **Now believe:** Pass words, not positions, across any boundary where the text may have been cleaned on the way. Check each word against what was read, skip what is not found (a missed mark is fine, a wrong mark is not), and test the claim "the page is unchanged" by comparing the page's HTML before and after, not by looking.

**In my words:**

## 2026-11-30 — One settings page per computer turned out to mean two

- **Expected:** A single Settings page would hold every choice, and a reader who set "On-device only" would have it everywhere.
- **Happened:** Sidebar runs as two separate things, the website and the Chrome extension, and each keeps its own storage; a web page cannot read an extension's. Syncing them through the account would also have meant sending the reader's private "personal context" text to the cloud, which the hard rules forbid. So each copy has its own settings and each Settings page says which copy it changes. Building the page also showed how many designed settings control features that do not exist yet; those are shown with the unusable options switched off and a line saying what will use them. Two owner requests arrived mid-build (sign out, and install steps for a file-based install); both changed what the setup page and the navigation say.
- **Now believe:** Every settings screen has to say which copy it changes, and any text that must stay private is a reason not to sync. A control that does nothing should say so on the screen rather than pretend.

**In my words:**

## 2026-11-30 — A topic watch did not need a search of its own

- **Expected:** A topic watch would need its own search machinery: something to run every night, something to remember what it had already shown, and something to say whether a bill had "moved".
- **Happened:** The nightly index of official bill descriptions and the related-bills search already answered "which bills match these words", so creating a watch is one call to the search that exists, and the nightly check is the same search run in memory with no outside request. "Moved" turned out simpler to read from the official record when the page opens than to store: it works for Wisconsin, whose index has no dates, and there is nothing to keep in step. The expensive parts were not the matching but the promises around it: the words are the reader's own, so saving them needed a plain statement, a ledger row and rules a test can break; and a name typed as a topic needed refusing on both the page and the server.
- **Now believe:** Build the index once and ask it many questions. Spend the care on what the reader is told and on what the database will accept, not on a second search.

**In my words:**
