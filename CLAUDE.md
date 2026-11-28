# Sidebar: rules for the coding agent

Sidebar is a Chrome extension (Manifest V3 side panel) plus a web app that shows the legislation behind a news story. It is an entry for the Firebase #BuildHybridAI 2026 hackathon, due Monday Nov 30, 2026 at 2:00 PM PT. Read `KICKOFF.md` first, then `docs/PRD.md` for detail.

## Hard rules

1. **Firebase AI Logic only.** Every model call goes through the Firebase AI Logic client SDK (`firebase/ai`). Never use another Gemini SDK or a direct HTTP call to Gemini, including in Cloud Functions. The hackathon checks that AI Logic is imported and called at runtime.
2. **Private input stays on the device.** Any prompt that contains article text, the user's personal context, the interest profile or the user's own writing uses an ONLY_ON_DEVICE model instance. It fails with a clear message; it never falls back to the cloud. Build these prompts in one module that can only reach the on-device instance.
3. **Cloud calls carry public text only, with consent.** Only public bill text, official summaries or public filings go to the cloud, after the consent prompt or a saved "always allow".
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
- All UI lives in the side panel and the web app. Nothing is injected into news pages in this version.

## Scope discipline

- Build the five must-have items in `KICKOFF.md` section 2 first, fully, before any should-have item.
- Should-have items are built in the listed order and each must be skippable.
- Do not build anything the PRD marks "Later".
- If a task is taking more than twice its estimate, stop and say so.

## Required in the README before submission

- "Built with": Context7, Firebase agent skills, library and SDK versions
- "Where Firebase AI Logic runs": a table of file, function and inference mode for every call
- Setup steps a judge can follow, including the App Check debug token
- An open source licence (Apache 2.0 preferred) visible in the repo's About section

## Mockups

`mockups/` holds twelve screens as Design Component source files. They are a reference for layout, copy and states, not code to reuse. See `mockups/README.md`.
