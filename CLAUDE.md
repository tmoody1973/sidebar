# Sidebar: rules for the coding agent

Sidebar is a Chrome extension (Manifest V3 side panel) plus a web app that shows the legislation behind a news story. It is an entry for the Firebase #BuildHybridAI 2026 hackathon, due Monday Nov 30, 2026 at 2:00 PM PT. Read `KICKOFF.md` first, then `docs/PRD.md` for detail.

## Hard rules

1. **Firebase AI Logic only.** Every model call goes through the Firebase AI Logic client SDK (`firebase/ai`). Never use another Gemini SDK or a direct HTTP call to Gemini, including in Cloud Functions. The hackathon checks that AI Logic is imported and called at runtime.
2. **Private input stays on the device unless the reader sends it.** Any prompt that contains article text, the user's personal context, the interest profile or the user's own writing uses an ONLY_ON_DEVICE model instance. It fails with a clear message; it never falls back to the cloud on its own. Build these prompts in one module that can only reach the on-device instance. Two reader-approved exceptions exist (Tarik, 2026-11-29, decisions 015 and 017). Each sits behind its own consent prompt that says exactly what will be sent, is asked every time, lives outside the private module, and writes a ledger row that counts as private text sent: (a) reading an article in the cloud when the on-device model is not available: still downloading, not downloaded yet, the computer cannot run it, or the browser is not Google Chrome ("Use cloud for this article", "Continue with cloud"); (b) a question the reader types into "Ask about this bill", sent with the public bill text. Personal context, the interest profile and position notes have no exception. Consent is asked again for each step that sends article text (the read, and separately the related-bills search), and the ledger counts one "article text sent" per approval (Tarik, 2026-11-29, decision 020). "On-device only" mode turns both off.
3. **Cloud calls carry public text only, with consent.** Only public bill text, official summaries or public filings go to the cloud, after the consent prompt or a saved "always allow". The only other cloud calls are the two reader-approved exceptions in rule 2, which can never be saved as "always allow".
4. **The model never supplies facts.** Bill status, sponsors, dates and amounts come from official records fetched by code. Validate every bill number the model returns against a pattern and then the official source; drop anything that does not resolve.
5. **Log everything.** Every AI call and every outbound request writes a row to the privacy ledger, with `inferenceSource` for AI calls and exactly what was sent for requests.
6. **No keys in the repo or the extension.** Data API keys live in Cloud Functions. The repo is public.
7. **Neutral by design.** No scoring, ranking or grading of legislators. No party colours. No true/false verdicts. Same layout and fields for every bill and legislator. Wording stays careful: "related because", "check the official text".

## Documentation rules

- Before writing code against any library, fetch its current docs with the **Context7** skill. Do not rely on remembered APIs. This matters most for Firebase AI Logic, App Check, Chrome extensions and the Prompt API, HeroUI v3, Tailwind CSS v4 and React 19.
- Use the **Firebase agent skills** for project setup, App Check, Remote Config, Firestore rules, Authentication, Hosting and Functions.
- For APIs Context7 does not cover (Open States, LDA.gov, Congress.gov, GovInfo, Wisconsin Legislature), read the official page and confirm with a real request before coding against it.
- If the docs and the PRD disagree on an API name or parameter, the docs win. Note the difference in the commit message.

## Stack

- Extension: Manifest V3, side panel, content script, TypeScript, Vite
- Web app: React 19, Vite, Tailwind CSS v4, open source HeroUI v3, Firebase Hosting
- Firebase: AI Logic (hybrid inference), App Check, Firestore, Authentication, Remote Config, Cloud Functions
- Local storage (`chrome.storage.local`, IndexedDB): personal context, reading trail, interest profile, privacy ledger. These never go to Firestore unless the user opts in.
- Model names, prompts and the cloud token cutoff live in Remote Config.

## UX rules (full list in the PRD, "UX standards")

- Every panel has four states: loading (skeleton plus one line of text), empty, error (with Retry), success.
- One primary action per screen and per card.
- One source badge per card: On-device, Cloud or Lookup. Colour never carries meaning alone.
- Use HeroUI components as they come. No clickable `div`s. Controls at least 44 px tall; text contrast at least 4.5 to 1.
- All controls live in the side panel and the web app. After the reader clicks Read, Sidebar may highlight what it found inside the article (bill numbers, named legislators, policy ideas), as the mockups show (decision 016). It adds no controls to the page, changes nothing else, and sends nothing.

## Scope discipline

- Scope is the full product (Tarik, 2026-11-29, decision 018): all twelve screens in `mockups/` and every feature they show, including items that `KICKOFF.md`, the PRD or `mockups/README.md` mark Should or Later. Those tiers set the build order; they do not cut scope.
- A screen is done when it matches its mockup file in layout, copy and states. Compare with the file, not with a summary.
- Build in the order of the full-product plans in `docs/superpowers/plans/`; each phase is checked against the designs and the article test set before the next starts.
- If a task is taking more than twice its estimate, stop and say so.

## Required in the README before submission

- "Built with": Context7, Firebase agent skills, library and SDK versions
- "Where Firebase AI Logic runs": a table of file, function and inference mode for every call
- Setup steps a judge can follow, including the App Check debug token
- An open source licence (Apache 2.0 preferred) visible in the repo's About section

## Mockups

`mockups/` holds twelve screens as Design Component source files. They are a reference for layout, copy and states, not code to reuse. See `mockups/README.md`.
