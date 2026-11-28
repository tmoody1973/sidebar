# Sidebar: build kickoff

**Sidebar: the law behind the news, read privately.**
A Chrome extension plus a web app that shows the legislation behind any news story. An on-device model (Gemini Nano) reads the article; only a bill number or a few topic words leave the computer; a privacy ledger proves it.

- **Hackathon:** Firebase #BuildHybridAI 2026 (Devpost)
- **Deadline:** Monday, Nov 30, 2026, 2:00 PM PT / 4:00 PM Central
- **Prize target:** Best Web/Chrome App ($3,000), outside shot at a runner-up prize
- **Full spec:** `docs/PRD.md` (22 sections). This file is the short version for starting work.

---

## 1. Decisions already made (do not reopen in brainstorming)

| Area | Decision |
| --- | --- |
| Name | Sidebar, with the tagline above. Trademark, domain and Chrome Web Store checks still to do. |
| Platform | Chrome extension (Manifest V3 side panel) + hosted web app. One submission. |
| AI | Every model call goes through the Firebase AI Logic client SDK. No other Gemini SDK, no raw HTTP to Gemini, including in Cloud Functions. |
| On-device | Gemini Nano via hybrid inference. Anything containing article text, the personal profile or the user's own writing is ONLY_ON_DEVICE and never falls back to cloud. |
| Cloud | `gemini-3.5-flash-lite` for short tasks; `gemini-4-hydrogen` for long bills; `gemini-4-neon` only if Hydrogen is weak (needs Blaze). Names in Remote Config. Cloud calls need user consent. |
| Firebase | AI Logic, App Check (required), Firestore, Authentication (anonymous, then Google), Remote Config, Cloud Functions, Hosting. No Clerk, Neon or Convex. |
| UI | React 19 + Vite + Tailwind CSS v4 + open source HeroUI v3. HeroUI Pro is optional and not needed for Monday (see PRD for the licence note). |
| Facts | Status, sponsors and dates come from official records fetched by code. The model explains; it never supplies facts. Unresolved bill numbers are dropped, never shown. |
| Article text | Extracted locally in the browser. No third-party extraction service for anything tied to a user. |
| Neutrality | No scoring or ranking of legislators, no party colours, no true/false verdicts, same layout for every bill. |
| Docs | Use the Context7 skill for all library documentation and the Firebase agent skills for Firebase setup. Docs win over the PRD on API names. |

## 2. What to build, in order

**Must have (this is the submission):**

1. Side panel: bill cards for a story that cites a bill number (extract on-device, look up, summarize, source badge)
2. Save to docket; web app docket with the "changed" strip
3. Bill page: header, plain-language summary, timeline, sponsors
4. Privacy ledger (every AI call and outbound request logged)
5. Model download and status, App Check, anonymous + Google sign-in, Remote Config, hosted URL, open source licence

**Should have, in this order, only after the five above work and are polished:**

1. Stories with no bill number: policy ideas found, related bills ranked with a reason
2. Second opinion (Nano and cloud summarize the same public text; show where they differ)
3. One prepared mailer or screenshot image (image input)
4. Lobbying panel precomputed for one demo bill (LDA.gov)
5. One hard-coded feed scanned on open ("42 stories, nothing sent")
6. One legislator line on the Who's who card

**Do not build before Monday:** client folders, legislator record page, alerts, citations, CSV, reading-level switch, take action, full feeds feature, anything marked Later in the PRD.

**Feature freeze:** Sunday evening. After that, polish, test and record only.

## 3. Unverified things to settle in the first hour

These decide the architecture. Test each before planning further.

1. **Does Gemini Nano run inside an extension side panel through the AI Logic SDK?** Build a bare side panel that prints extracted entities as JSON from a real article and shows `inferenceSource`. If it fails, the fallback is the hosted web app running the AI calls, with the extension passing page text to it locally.
2. **App Check in the extension:** confirm a debug token works there (the rules accept debug tokens); reCAPTCHA Enterprise on the web app.
3. **curl each data source with a real key:**
   - Congress.gov API: bill by number, and a member's sponsored legislation
   - GovInfo Search Service: keyword search scoped to bills in the current Congress
   - Open States v3: `/bills` with `q` and jurisdiction; `/people.geo`; real rate limits
   - A Wisconsin Legislature page with `.json` appended
   - LDA.gov `/filings/`: is there a text filter on specific lobbying issues, or only issue code, year and period?
4. **Cloud model:** does the chosen model work as the cloud side of a hybrid instance? Compare Hydrogen and Neon on one long bill.
5. **Exact SDK names:** confirm `getAI`, `getGenerativeModel`, `GoogleAIBackend`, `InferenceMode` and `inferenceSource` against current docs via Context7. The sketch in the PRD discussion was written from docs read on Nov 27 and is not verified code.

## 4. Schedule from Saturday midday

The PRD's day-by-day table assumed a Friday start. Compressed version:

| When | Goal | Proof |
| --- | --- | --- |
| Sat afternoon | First-hour tests above; Firebase project set up; bill-number path end to end in the side panel | A real article produces a correct card with an on-device badge |
| Sat evening | Save to docket; web app docket and bill page; hosted | A bill saved from an article appears in the hosted app |
| Sun morning | Privacy ledger; four states per panel; design pass | Ledger shows every call; no blank or broken state |
| Sun afternoon | Should-have items in order, as many as fit | Each one works on its prepared example |
| Sun evening | Freeze. Run the 20-article test plan; three-person usability test | Zero wrong matches; five demo articles chosen |
| Mon morning | Record the video (3 min max); README; Devpost description | Submitted by 2:00 PM Central, two hours early |

## 5. Starting in Claude Code with Superpowers

Put this folder at the root of a new repo so `CLAUDE.md` is picked up, then:

**Step 1: brainstorming.** Start the Superpowers brainstorming skill and give it this:

> Read KICKOFF.md, CLAUDE.md and docs/PRD.md. The product decisions in KICKOFF section 1 are settled; do not reopen them. Use brainstorming to settle only what is still open: the results of the first-hour tests in KICKOFF section 3, the repo layout for an extension and a web app sharing one AI module, the Firestore rules, and the smallest version of each must-have feature. I have until Monday 4 PM Central. Ask me one question at a time and keep it short. End with a design doc for the must-have scope only.

**Step 2: writing the plan.** Start the Superpowers plan-writing skill and give it this:

> Write the implementation plan from the design doc. Scope: the five must-have items in KICKOFF section 2, then the should-have items in the listed order as separate, skippable phases. First task is the Nano-in-side-panel spike. Every task that touches a library starts by fetching current docs with Context7; Firebase setup tasks use the Firebase agent skills. Each task ends with a check I can see in the browser. Include tasks for the README sections "Built with" and "Where Firebase AI Logic runs", the 20-article test plan in the PRD, and the submission checklist.

**Step 3: build** from the plan, one phase at a time, committing after each working check.

## 6. What is in this package

| Path | What it is |
| --- | --- |
| `KICKOFF.md` | This file |
| `CLAUDE.md` | Standing rules for the coding agent |
| `docs/PRD.md` | The full PRD, exported Nov 28 |
| `docs/users-and-features.pdf` / `.txt` | The five personas and the features each needs |
| `mockups/` | Twelve screen mockups as source files, plus a guide to reading them |

Live versions: PRD https://claude.ai/artifact/6HxEMRbi46EG872fmzwJ8t · users doc https://claude.ai/artifact/JtbRXeKvbMNadu2peFMjfk · mockups https://claude.ai/artifact/2YA98zqG3HsP7mLyemRUto
