# Full Product 2A: Settings and Onboarding Match Their Designs — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** The Settings page (`mockups/Settings.dc.html`, all 14 settings) and the Onboarding page with model setup (`mockups/Onboarding.dc.html`) exist on the website and in the extension's pages, match their designs in layout, copy and states, and every control either works on real data or says plainly that its feature is not built yet.

**Architecture:** Written once in `packages/ui`, packaged twice (decision 003; plan 0C decision D5: the shell is on the extension's pages too). One typed device-settings store with two adapters (website `localStorage`, extension `chrome.storage.local`), each copy showing its own store (plan 0C decision D1, extended here as D1 below). The panel's model-download logic moves into one hook, `useModelSetup`, used by the panel, Settings and Onboarding. Settings sections are separate files so four builders can work in parallel after Task 1.

**Tech Stack:** React 19.3.1, `@heroui/react` 3.2.8 (ToggleButtonGroup + ToggleButton, ProgressBar, TextArea, Select + ListBox, Label, Description, Card, Alert, AlertDialog, Modal, Button, Link, Skeleton), Tailwind CSS 4.3.5, Firebase JS SDK 13.4.0 (`firebase/ai` 3.1.0, `firebase/auth` `deleteUser`), Vitest 5.1.2 + Testing Library, `@playwright/test` 1.65.1. No new dependency.

**Spec:** `mockups/Settings.dc.html`, `mockups/Onboarding.dc.html` (every line, inline styles, `renderVals()`), `mockups/README.md`; `CLAUDE.md` rules 2, 3, 5, 6, 7 and "Local storage"; `docs/PRD.md` §Onboarding (349-354), §Account and settings (356-360), §Settings (530-551), §UX standards (557-578); `.superpowers/sdd/2026-11-29-full-product/{GAP-LIST,audit-C-unbuilt-web,audit-D-prd-features}.md`; decisions 005, 015, 017, 018, 020, 021; plan `2026-11-30-full-0c-website-shell-docket-ledger.md` (house style, D1, D2, D5).

**Docs checked (2026-11-30):** HeroUI 3.2.8 has no Context7 index; every component above confirmed in `node_modules/@heroui/react@3.2.8/dist/components/*/index.d.ts` (`ProgressBar.Track/Fill/Output`, `TextArea`, `ToggleButtonGroup` `isDetached`, `Switch`, `RadioGroup` also present but not used: the design is toggle rows). `firebase/ai` 3.1.0 read in `node_modules/@firebase/ai/dist`: `initializeDeviceModel(onDownloadProgress)` calls `LanguageModel.create({ monitor })`, reports `e.loaded` in 0–1, must follow a user click, and ignores a second callback while its own download is in flight. Context7 `/websites/developer_chrome_extensions`: Prompt API needs 22 GB free on the Chrome-profile volume, GPU with more than 4 GB VRAM or 16 GB RAM and 4 cores, Windows 10/11, macOS 13+, Linux or ChromeOS Chromebook Plus, an unmetered connection; "the model is downloaded separately the first time an origin uses the API"; `runtime.onInstalled` reason `"install"` + `tabs.create` (no permission). Context7 `/firebase/firebase-js-sdk` (13.4.0 not indexed): `deleteUser(user)` needs a recent sign-in, else `auth/requires-recent-login`. Remote Config: no setting reads it, not checked.

---


> **Owner approval (2026-11-30, 11:03 CST, Tarik, AskUserQuestion):** every routine decision in this plan takes its RECOMMENDED option. Cross-plan rulings: topic watches are stored in the reader's account as the opt-in, checked nightly on the server (3a W1); the "Moved" and "Hearing" tags are GREY with the word, because amber is reserved for cloud sends (overrides the designs; 3a W6 and 5 D5). Build now (before the ~3:15 PM CST freeze): 0D bill page, 2a settings + onboarding, 0E highlights; the rest after submission.

## Decisions needed from the owner

Recommendation first; tasks are written for it.

**D1. The "shared device-settings store" problem.** Settings live per origin: the website's `localStorage` (`localStorageAiMode`, `localStorageConsent` in `apps/web/src/services.ts:44-45`) and the extension's `chrome.storage.local` (`apps/extension/src/panel/Settings.tsx:6-7`). A web page cannot read extension storage.
- **(a) Recommended: one schema, two copies, each page says which copy it edits.** Same code and keys; the website's Settings carries one scope line (NEW). Cost: a reader who sets "On-device only" in the extension must set it again on the website.
- **(b) Bridge via `externally_connectable`.** Cost: everything 0C D1(b) lists, and here worse: personal context would become readable by any script that ever runs on the website.
- **(c) Sync through Firestore `users/{uid}`.** Cost: impossible for personal context (rule 2, CLAUDE.md "Local storage"); rules change and deploy; and after a Google sign-in the website and extension can be different accounts (decision 021), so it would not even join them.

**D2. Settings whose feature does not exist yet** (Reading trail "Sync to account", View, Reading level, Location, When to run "Automatically on approved sites", Alerts).
- **(a) Recommended: show each row as designed; options with no effect are disabled, and a one-line note under the row says what will use it** (e.g. "Not built yet. The bill page will use this for its summaries."). The value is stored with the PRD default, and the plan that builds the consumer enables the option (see "Handed to later plans"). Cost: several visible "not built yet" lines on a judged screen.
- **(b) All options selectable, stored, silently unused.** Cost: a reader picks "Weekly digest" and never gets one.
- **(c) Hide the rows.** Cost: the page no longer matches its design (decision 018).

**D3. Personal context before "What this means for you" exists.** Rule 2 has no exception for it: it is only ever read by the private on-device module, never sent, never logged.
- **(a) Recommended: build the input now** (Settings textarea and Onboarding step 4), saved on this device only, with the line "Sidebar does not use this yet. When it does, it stays on this device." (NEW). Cost: storing private text that nothing reads yet (the reader can empty it; Delete everything clears it).
- **(b) Labelled placeholder card, no input.** Cost: the designed textarea and onboarding field are missing until phase 2's feature plan.

**D4. Where View and Location live.** PRD 551: "Location and view sync with the account"; `firestore.rules:45-52` allows only `createdAt` and no update.
- **(a) Recommended: device only, like every other setting** (D1a). Cost: not synced across computers; PRD line 551 is overruled.
- **(b) Firestore `users/{uid}` fields per PRD.** Cost: rules change and deploy (ask first); a district is a political signal stored in the cloud; account split of decision 021.

**D5. What "Use cloud only instead" (Onboarding step 2) does.** Decision 015: article text goes to the cloud only with consent asked every time, never saved.
- **(a) Recommended: no stored effect.** The step shows "Skipped" and the line "Sidebar will ask you before each article is read in the cloud." (NEW). Chrome may keep downloading; the panel already offers the cloud per article. Cost: the button changes nothing durable.
- **(b) A stored "cloud reading preferred" flag that stops the panel offering the download first.** Cost: new state in the panel's no-model screens; still one consent per article.
- Not allowed: saving consent as "Always allow" for articles (rule 2, decision 015).

**D6. Where Onboarding opens.**
- **(a) Recommended: the extension opens `onboarding.html` once on install; the website serves `/setup`, linked from the landing page's install button** (`App.tsx` passes `installHref="/setup"` instead of `"#try"`). Cost: the landing page's install button stops scrolling to `#try`.
- **(b) Extension only.** Cost: a reader on the website has no model setup.

**D7. "Add to Chrome" before a Chrome Web Store listing exists** (GAP-LIST: URL still needed from Tarik).
- **(a) Recommended: constant `EXTENSION_INSTALL_URL`; until the listing exists it points to the README's "Setup for judges" and the button reads "How to add the extension" (NEW); with the store URL it reads "Add to Chrome".** In the extension copy the step is Done. Cost: the design's label waits for the listing.
- **(b) "Add to Chrome" linking to the README.** Cost: the label promises a store page that is not there.

**D8. "Delete everything" and the extension's account row.**
- **(a) Recommended: delete this account's saved bills and `users/{uid}`, then this copy's device data (settings, ledger), then `deleteUser`.** The website signed in from the extension shares its account (`openOnTheWeb` pass), so the copy names both. The extension has no Google sign-in: its account card replaces "Sign in with Google" with the existing "Open on the web" (primary) and says "This extension uses Sidebar without signing in. Sign in with Google on the website." (NEW). Cost: one more undesigned sentence; a Google user may be asked to sign in again before the account itself is removed.
- **(b) Device data only.** Cost: the bills and the account stay in Firestore; the button's name is then untrue.

---

## Design inventory

Values from the files' inline styles; "sample" = `renderVals()`, replaced by real data. Colours: ink `#101828`, secondary `#475467`, body `#344054`, border `#E4E7EC`, row rule `#F0F2F5`, control `#D0D5DD`, page `#F6F7F9`, primary `#1F4FD8`, pressed `#E3ECFF`/`#163BA6`, on-device `#0B6B50`/`#E3F4EE`, cloud `#7A3A05`/`#FDF0E1`, neutral `#344054`/`#F0F2F5`, danger `#B42318`.

### Settings (1360 × 1500, inside the 0C shell, nav "Settings" current)
- Main as the shell, plus `max-width: 980px` (Settings only). H1 "Settings" Space Grotesk 30px 600. Every section: white, 1px `#E4E7EC`, radius 12px, padding 20px 24px.
- **On-device model** card: flex-wrap, gap 16px, centred, space-between; text block `flex: 1 1 320px`; H2 17px 600; line 14px `#475467` margin-top 4px "Gemini Nano is downloaded and ready on this computer. It runs inside Chrome."; bar 8px, radius 4px, `#0B6B50`, margin-top 12px, `aria-label` "Download complete"; button **Check this device** (44px, padding 0 14px, radius 8px, 1px `#D0D5DD`, white, 14px 600, `#101828`).
- **Group cards** (column): H2 17px 600, margin 0 0 4px. Row: flex-wrap, gap 8px 24px, centred, space-between, padding 14px 0, top border `#F0F2F5`; text `flex: 1 1 300px`; label 14px 600; help 13px / 1.45 `#475467` margin-top 2px; options `role="group"` named by the label, gap 6px; each 44px min, padding 0 14px, radius 8px, 13px; pressed 1px `#1F4FD8`, `#E3ECFF`, `#163BA6`, 600; not pressed 1px `#D0D5DD`, white, `#344054`, 500.
  - Privacy and AI: **AI mode** "On-device only turns off every cloud feature." [On-device only · *On-device first*]; **Cloud consent** "When a bill is too long for the on-device model." [*Ask every time* · Always allow · Never]; **Reading trail** "The list of articles that led you to bills." [*This device only* · Sync to account]; **Keep privacy ledger for** "How long the log of requests is kept." [7 days · *30 days* · Until cleared].
  - About you: **View** "Changes which panels show first." [*Citizen* · Journalist · Student]; **Reading level** "For summaries and explanations." [Plain · *Standard* · Detailed]; **Location** "Used to show your legislators. Wisconsin, WI-4." [Change] (nothing pressed; "Wisconsin, WI-4" is sample).
  - Behavior: **When to run** "Sidebar reads a page only when this allows it." [*Only when clicked* · Automatically on approved sites]; **Alerts** "When a watched bill or topic changes." [*Off* · Weekly digest · When a bill moves].
- **Personal context** card (column, gap 10px): header flex-wrap gap 8px space-between: H2 "Personal context" + chip "Never leaves this device" (12px 500 `#0B6B50` on `#E3F4EE`, padding 4px 9px, radius 10px); label 13px `#475467` "Describe yourself in a sentence or two. Sidebar uses it to explain what a bill means for you."; textarea rows 3, full width, 1px `#D0D5DD`, radius 8px, padding 10px 12px, 14px, resize vertical; sample "I rent an apartment in Milwaukee, have employer health insurance and two kids in public school."
- **Account and data** card: flex-wrap gap 12px, centred, space-between; text `flex: 1 1 300px`: H2 "Account and data", line 14px `#475467` "Using Sidebar without signing in. Sign in to sync your docket across devices."; buttons gap 8px, 44px, padding 0 14px, radius 8px, 14px 600: **Sign in with Google** (primary `#1F4FD8`, white, no border), **Export my data** (secondary), **Delete everything** (white, 1px `#B42318`, text `#B42318`).

### Onboarding (1360 × 1060, full page, no shell)
- Page `#F6F7F9`, padding 40px 24px, column centred, gap 28px; every block `width: 100%; max-width: 1040px`.
- Top row (flex-wrap gap 12px space-between centred): wordmark "Sidebar" Space Grotesk 20px 600; link "Skip setup" 14px → docket.
- Intro (gap 8px): H1 "The law behind the news, read privately." Space Grotesk 36px 600 line-height 1.15; p 17px / 1.5 `#344054`, max-width 640px: "Sidebar finds the legislation behind any story, on your own computer. Three things to know, then four quick steps."
- Three cards: grid `repeat(auto-fit, minmax(240px, 1fr))`, gap 16px; radius 12px, padding 20px, gap 6px; title 15px 600; body 14px / 1.5.
  1. `#E3F4EE`, text `#0B6B50`: "It reads on your device" / "An AI model inside Chrome reads the article. The article never leaves your computer."
  2. white, 1px `#E4E7EC`, body `#344054`: "It looks up public records" / "Only a bill number or a few topic words are sent, to official legislative sources."
  3. `#FDF0E1`, text `#7A3A05`: "It asks before using the cloud" / "Very long bills need a bigger model. You approve each time, and only public bill text is sent."
- Steps (column, gap 12px). Step card: white, 1px `#E4E7EC` (current: 2px `#1F4FD8`), radius 12px, padding 20px 24px, flex-wrap gap 16px, centred (step 4 top-aligned). Circle 36px, 600: done `#0B6B50`/white, current `#1F4FD8`/white, upcoming `#F0F2F5`/`#344054`. Text `flex: 1 1 320px`; H2 17px 600; line 14px `#475467` margin-top 2px. Done chip 13px 600 `#0B6B50` on `#E3F4EE`, padding 6px 12px, radius 12px.
  1. "Check this computer" / "Chrome 139 or later on a desktop or laptop. This computer is supported." / chip "Done".
  2. (current; inner gap 8px) "Download the on-device model" / "A one-time download that takes several minutes. You can keep browsing." / bar 8px radius 4px track `#E4E7EC` fill `#1F4FD8` at 62%, `aria-label` "Download 62 percent complete" / "Downloading: 62%" 13px `#344054` / secondary **Use cloud only instead** (44px, padding 0 16px).
  3. "Add the Chrome extension" / "Puts the Sidebar button next to your address bar. It reads a page only when you click it." / primary **Add to Chrome** (44px, padding 0 16px, `#1F4FD8`).
  4. (inner gap 10px) "After your first bill: tell Sidebar about you (optional)" + chip "Never leaves this device" (as Settings); toggle group "How you will use Sidebar" [*Citizen* · Journalist · Student] (Settings option style); fields row gap 8px: "State" (13px 500; select 44px, `flex: 1 1 160px`, option Wisconsin) and "A sentence about you, so bills can be explained in your terms" (`flex: 3 1 320px`; input 44px, placeholder "e.g. I rent, have employer insurance, two kids in public school").
- Footer row (space-between): 13px `#475467` "No account needed. You can sign in later to sync across devices." + link **Go to my docket** (48px, padding 0 20px, radius 8px, `#101828`, white, 15px 600).
- Neither file designs a loading, empty or error state.

### Contradictions (design vs rules, PRD or code)
1. Onboarding card 3 says "only public bill text is sent" and "You approve each time"; decisions 015/017 allow article text and the reader's question with consent, and "Always allow" exists for public summaries. NEW WORDING for the owner: "Very long bills, and computers without the on-device model, need a bigger model. Sidebar asks first and shows exactly what will be sent." Step 2's "Use cloud only instead" contradicts the original sentence too.
2. Two strong buttons on Onboarding ("Add to Chrome" blue, "Go to my docket" `#101828`) vs one primary per screen. Kept as designed; owner may overrule.
3. PRD UX §1 "the model download starts in the background" vs Chrome and `firebase/ai`: the download must follow a click. Onboarding step 2 and Settings start it from a click.
4. PRD Settings building blocks (switches, radio groups) vs the design's toggle rows: design wins. Existing `SettingRow` (`packages/ui/src/AiModeControl.tsx:8`) uses raw `<button>`s with the comment "HeroUI has no such group"; HeroUI 3.2.8 has `ToggleButtonGroup` (used by the docket, `DocketControls.tsx:31`). Task 1 switches.
5. PRD lists "Approved sites" (a list) and model "storage used"; the design shows neither. Approved sites are needed only when "Automatically on approved sites" is enabled (D2: disabled). Storage used is not readable by a page.
6. PRD 551 vs `firestore.rules` for view and location (D4). PRD onboarding "three short screens" vs the design's one page: design wins.
7. README line 79 says the website has no AI mode control; decision 020 promised it with this page. Task 6 updates the README.

---

## Every setting: behaviour and storage

Store keys are the `DeviceSettings` names below; the website keeps them in its `localStorage`, the extension in `chrome.storage.local` (D1a). Existing keys `aiMode` and `cloudConsent` keep their names and raw-string values, so nobody's saved choice is lost. Nothing in this table goes to Firestore.

| # | Setting | Today | After this plan | Website copy | Extension copy |
| --- | --- | --- | --- | --- | --- |
| 1 | On-device model | Panel: status + "Get the on-device model" | `useModelSetup`: status, Check this device, download with progress, failure | This origin's model (`getModelStatus` on the page; may be `no-interface` where Chrome does not expose the API to web pages) | The model the panel reads with |
| 2 | AI mode | Extension works; website stores but has no control | Both controls work; device-only hides every cloud option | Governs the bill page's cloud summary | Governs all cloud reading and summaries |
| 3 | Cloud consent | Extension works; website `CloudConsent` reads it | Both controls work | yes | yes |
| 4 | Reading trail | Not built (0C D4a) | Stored `"device"`; "Sync to account" disabled (D2a) | Row shown, both options disabled, note "Kept by the Sidebar extension. This website does not read articles." (NEW) | "This device only" pressed; Sync disabled |
| 5 | Keep privacy ledger for | 5,000-row cap only | `ledger.prune(cutoff)` on each page start and on change; "Until cleared" never prunes | prunes the website ledger | prunes the extension ledger |
| 6 | View | none | stored; Journalist/Student disabled (D2a) | yes | yes |
| 7 | Reading level | none | stored; Plain/Detailed disabled (D2a; phase 1 builds the switch) | yes | yes |
| 8 | Location | none | Change opens a Modal: State (Wisconsin), U.S. House district 1–8, State Senate 1–33, Assembly 1–99, each optional; typed by the reader, no lookup, no request; help line shows "Wisconsin, WI-4" or "Not set." | yes | yes |
| 9 | When to run | click only | stored `"click"`; Automatically disabled | Note "Set in the Sidebar extension." (NEW), both disabled | Automatically disabled |
| 10 | Alerts | none | stored `"off"`; others disabled until a delivery channel exists | yes | yes |
| 11 | Personal context | none | D3a: TextArea, max 500 characters, saved on blur and 800 ms after typing stops; status "Saved on this device." | own copy | own copy |
| 12 | Sign-in | website Google button in nav | Account card: website = existing `signInWithGoogle` (signed in: "Signed in as {email}." and no button); extension = D8a | yes | D8a |
| 13 | Export my data | none | JSON download `sidebar-my-data-YYYY-MM-DD.json`: settings, ledger rows, docket entries (via existing `listDocket`, which logs its row) | yes | yes |
| 14 | Delete everything | none | D8a, AlertDialog | yes | yes |

Disabled-option note copy (NEW): View "Not built yet. Panels will use this to choose what shows first."; Reading level "Not built yet. The bill page will use this for its summaries."; Location "Not used yet. Take action will use it to show your legislators."; Alerts "Not built yet."; When to run (extension) "Automatic reading is not built yet."; Reading trail (extension) "Syncing is not built yet."

## Four states (NEW unless marked)

- **Settings page.** Loading: "Reading your settings on this device…" + skeletons: one 120 px model card, three group cards of 72 px rows, `aria-busy`. Empty: not a separate state (every setting has a default; personal context's empty state is the textarea with the onboarding placeholder). Error: one row unreadable → that row presses nothing and shows KEPT "Could not read this setting."; a failed save → KEPT "Could not save this setting. Try again."; store unusable (`localStorage` blocked) → `Alert` "Could not read your settings on this device. Nothing was changed." + Retry. Success: as designed. Website scope line under the H1 (D1a): "These settings apply to this website on this computer. The Sidebar extension has its own; open them from the panel."
- **Model card** (`ModelStatus | "checking" | "preparing" | "failed"`): checking "Checking this computer…"; available = design line, full green bar, Check this device; downloadable "Gemini Nano is not downloaded yet. It downloads once (about 4 GB) and needs about 22 GB of free disk space." + **Get the on-device model** (KEPT label); downloading "Gemini Nano is downloading: 62%. You can keep browsing." (no percent known: "Gemini Nano is downloading. You can keep browsing." with an indeterminate bar); preparing KEPT "Getting the model ready" / "This takes a minute or two after the download."; unavailable KEPT title "This computer cannot run the on-device model" + "It needs 22 GB of free disk space, and a graphics card with more than 4 GB of memory or 16 GB of RAM and 4 CPU cores." + KEPT link "Learn what is needed" (`REQUIREMENTS_URL`); no-interface KEPT "Sidebar needs Google Chrome" + "On-device needs Chrome 139 or later on a desktop or laptop." (KEPT); failed "The download did not finish. Check your connection and free disk space, then try again." + **Try again**. When the cloud is offered (AI mode on-device first) unavailable/no-interface add "Sidebar can still read an article in the cloud. It asks you every time."; device-only adds KEPT "Sidebar is set to On-device only, so it will not use the cloud."
- **Account and data.** Export: pending "Preparing your file…", error "Could not prepare your file. Nothing was sent." Delete dialog: heading "Delete everything?"; body (website) "This deletes your saved bills and your Sidebar account, and the settings and privacy ledger this website keeps on this computer. If you opened this website from the extension, the extension uses the same account. This cannot be undone. Use Export my data first if you want a copy." (extension: "…this extension keeps…"); buttons "Cancel", "Delete everything" (danger). Offline (`navigator.onLine === false`): "You are offline. Nothing was deleted." Partial: bills deleted but `auth/requires-recent-login` → "Your saved bills and this computer's Sidebar data are deleted. Sign in with Google again, then press Delete everything to remove the account itself." Any other failure before the local step → "Could not delete everything. Your data was not changed on this computer. Try again."; success → navigate to the docket with message "Everything was deleted."
- **Onboarding.** Loading: step 1 line "Checking this computer…", step 2 waits (grey). Step 1: supported (available/downloadable/downloading) = design + Done; unavailable/no-interface = the model card's copy for that status, chip "Not supported" (grey, `#344054`/`#F0F2F5`), status check throws = "Could not check this computer." + Try again. Step 2 (current while not available): downloadable "A one-time download of about 4 GB that takes several minutes. You can keep browsing." + **Get the on-device model** (primary inside the step) + **Use cloud only instead**; downloading = design (unknown percent: "Downloading…"); preparing KEPT; available "Ready. It runs inside Chrome." + Done; failed as the model card; unsupported "This computer cannot run the on-device model. Sidebar can read an article in the cloud instead, and asks you every time." (device-only: KEPT ON_DEVICE_ONLY line, no cloud button); skipped (D5a) chip "Skipped" + D5a line. "Use cloud only instead" is hidden in device-only mode. Step 3: extension copy Done "Sidebar is added to Chrome."; website per D7a. Step 4: writes `view`, `location.state`, `personalContext` (D3a; Journalist/Student disabled per D2a), save errors KEPT "Could not save this setting. Try again."

---

## Global Constraints

- CLAUDE.md hard rules 1–7 and UX rules. No model call is added. `prepareModel` (existing) is the only AI call path touched, and it sends nothing.
- Rule 2: `personalContext` is never written to Firestore, never placed in a ledger row's `sent`, never logged with `console.*`, and never passed to anything in `packages/ai` except, later, the private module. A unit test enforces where the key may appear.
- Rule 5: Delete everything's Firestore deletes go through the existing `removeBill` (each appends its row), plus one row "Delete your account" / `where: "account"` / `sent: "Account deletion request"` (NEW). Clearing the ledger is what the reader asked for, so those rows go with it; the dialog body says the privacy ledger is deleted. Export and location send nothing. The boundary test also allows `packages/ai/src/private.ts` once "What this means for you" reads the key.
- Copy verbatim from the design unless marked NEW (NEW WORDING FOR THE OWNER TO REVIEW) or KEPT. Sentence case, no exclamation marks.
- HeroUI components styled with `className` to the inventory; every control ≥ 44 px; contrast ≥ 4.5:1.
- Routes: website `/settings` (shell, current "Settings"), `/setup` (no shell, like `/`); extension `settings.html` (shell), `onboarding.html` (no shell). Links: "Skip setup" and "Go to my docket" → `/docket` / `docket.html`.
- **Ask before deploying.** Nothing here deploys; Hosting and the extension need a release afterwards. No rules change (D4a).

## Review Focus

1. **Unreadable or odd stored values** (blocked `localStorage`, `"device-first "` with a space, a number where a string belongs, invalid JSON): fail closed — AI mode reads device-only, consent "ask", retention "Until cleared" (never prune on doubt), personal context shows the error and is never overwritten by a failed read. Test in Task 1.
2. **Two Sidebar pages open at once** (panel + `settings.html`; two website tabs): choosing On-device only in one makes the other's cloud buttons disappear within one storage event. Test in Task 1 (adapter `subscribe`) and Task 2 (component).
3. **The download in odd states**: page closed and reopened mid-download (status `downloading`, no percent), `prepareModel` rejects, progress reaches 1 but `availability()` is not yet `available`. "Done" appears only when `availability()` says `available`. Test in Task 1 (`useModelSetup`) and Task 5.
4. **Personal context edge input**: a 5,000-character paste (cut to 500 with "Shortened to 500 characters." NEW), newlines, emoji, emptied field (stored `""`), typing then closing the tab within 800 ms (blur saves). Test in Task 3.
5. **Delete everything halfway**: offline, Firestore rejecting one bill, `requires-recent-login`: local data is cleared only after the Firestore deletes settle; every outcome has its sentence. Test in Task 4.

---

## File map and parallel work

| Task | Files it may touch | Runs alongside |
| --- | --- | --- |
| 1. Store, hooks, routes, page skeletons | `packages/ui/src/settings/{store,useDeviceSetting}.ts`, `packages/ui/src/{aiMode,consent,AiModeControl,index}.ts(x)`, `packages/ui/src/model/useModelSetup.ts`, `packages/ui/src/settings/SettingsPage.tsx` (composes stubs), stub files of Tasks 2–5, `packages/core/src/ledger.ts`, `apps/web/src/{routes,App,services}.ts(x)`, `apps/web/e2e/fakeServices.ts`, `apps/extension/{onboarding.html,vite.config.ts}`, `apps/extension/src/{service-worker.ts,pages/settings.tsx,pages/onboarding.tsx,panel/Settings.tsx,panel/App.tsx}`, `apps/{web,extension}/src/account.ts` (stubs), their tests | nothing (blocks 2–5) |
| 2. Model card + Privacy and AI | `packages/ui/src/settings/{ModelCard,PrivacyGroup}.tsx`, tests, `apps/web/e2e/settings-privacy.spec.ts` | 3, 4, 5 |
| 3. About you, Behavior, Personal context | `packages/ui/src/settings/{AboutYouGroup,LocationDialog,BehaviorGroup,PersonalContext}.tsx`, tests, `apps/web/e2e/settings-about.spec.ts` | 2, 4, 5 |
| 4. Account and data | `packages/ui/src/settings/{AccountData,exportData,deleteEverything}.ts(x)`, `apps/{web,extension}/src/account.ts`, tests, `apps/web/e2e/settings-account.spec.ts` | 2, 3, 5 |
| 5. Onboarding | `packages/ui/src/onboarding/*`, tests, `apps/web/e2e/onboarding.spec.ts` | 2, 3, 4 |
| 6. Records and docs | `README.md`, `docs/decisions/*`, `docs/LEARNING-LOG.md`, GAP-LIST, handoff | after 2–5 |

Each parallel builder starts a worktree from Task 1's commit; file sets are disjoint. QA screenshots go to `docs/qa/2026-11-30/2a-*`.

## Handed to later plans (interfaces they consume)

`useDeviceSetting(store, "view" | "readingLevel" | "location" | "readingTrail" | "whenToRun" | "alerts" | "personalContext")`; each consumer removes its value from the row's `disabledValues` and drops its note. Reading trail recording and sync, "What this means for you", interest profile, approved-sites editor and auto-run, alert delivery, Take action: not in this plan.

---

### Task 1: Store, hooks, routes, page skeletons

**Files:** as the File map. **Test:** `packages/ui/test/{settingsStore,useDeviceSetting,useModelSetup,personalContextBoundary}.test.ts(x)`, update `aiMode.test.ts`, `consent.test.ts`, `AiModeControl.test.tsx`; `packages/core/test/ledger.test.ts`; `apps/web/test/{routes,App}.test.ts(x)`; `apps/extension/test/serviceWorker.test.ts`; existing `apps/extension/test/App.states.test.tsx` unchanged and passing.

**Interfaces (produces):**
- `settings/store.ts`: `type LedgerDays = 7 | 30 | "forever"`; `interface Location { state: "WI"; congressional: number | null; stateSenate: number | null; assembly: number | null }`; `interface DeviceSettings { aiMode: AiMode; cloudConsent: CloudConsent; readingTrail: "device" | "sync"; ledgerDays: LedgerDays; view: "citizen" | "journalist" | "student"; readingLevel: "plain" | "standard" | "detailed"; location: Location | null; whenToRun: "click" | "approved-sites"; alerts: "off" | "weekly" | "moves"; personalContext: string }`; `SETTING_DEFAULTS` = PRD defaults (`"device-first"`, `"ask"`, `"device"`, `30`, `"citizen"`, `"standard"`, `null`, `"click"`, `"off"`, `""`); `parseSetting<K extends keyof DeviceSettings>(key: K, raw: unknown): DeviceSettings[K]` (fail closed per Review Focus 1; districts must be integers in range; personal context cut to 500); `interface SettingsStore { get<K>(k: K): Promise<DeviceSettings[K]>; set<K>(k: K, v: DeviceSettings[K]): Promise<void>; subscribe(k: keyof DeviceSettings, cb: () => void): () => void; clear(): Promise<void> }`; `localStorageSettings()` (JSON values, legacy raw strings for `aiMode`/`cloudConsent` accepted and still written raw; `subscribe` via `window` `"storage"` events plus same-page writes); `chromeStorageSettings()` (`chrome.storage.onChanged`, area `"local"`). `localStorageAiMode`, `chromeStorageAiMode`, `localStorageConsent`, `chromeStorageConsent` keep their signatures, built on these.
- `settings/useDeviceSetting.ts`: `useDeviceSetting<K>(store: SettingsStore, key: K): { value: DeviceSettings[K] | null; note?: string; choose(v: DeviceSettings[K]): void }` — today's `useStoredSetting` (`panel/Settings.tsx:15-61`) moved with its race guard and KEPT messages; panel's `useCloudSettings` uses it.
- `SettingRow` adds `disabledValues?: readonly T[]` and `detail?: string`; renders `ToggleButtonGroup selectionMode="single" disallowEmptySelection isDetached aria-label={label}` with `ToggleButton id={value} isDisabled=…`; a one-button row (Location) renders a secondary `Button`.
- `model/useModelSetup.ts`: `useModelSetup(deps: { getStatus(): Promise<ModelStatus>; prepare(onProgress: (f: number) => void): Promise<void> }): { status: ModelStatus | "checking" | "preparing" | "failed"; percent: number | null; check(): void; download(): void }` — the panel's `refreshStatus`/poll/`getModel` (`panel/App.tsx:72-108`) moved: 3 s poll while downloading or preparing; `percent` null until this page's `prepare` reports; fraction ≥ 1 → `"preparing"`; reject → re-check, `"failed"` unless the check says available or downloading. The panel keeps `warmUp` on available.
- `core/ledger.ts`: `Ledger.prune(before: number): Promise<number>` (same queue; drops rows with `at < before`; returns count); `retentionCutoff(days: LedgerDays, now: Date): number | null` (`null` for "forever").
- `apps/web`: `Route` gains `{ name: "setup" }` for `/setup`; `Services` gains `settings: SettingsStore`, `prepareModel: typeof prepareModel`, `exportData(): Promise<string>`, `deleteEverything(): Promise<DeleteResult>` (from `account.ts`; Task 4 defines `DeleteResult`); `App` prunes the ledger once at start with the stored `ledgerDays`; `/settings` renders `SettingsPage`, `/setup` renders `OnboardingPage`; landing `installHref="/setup"` (D6a). `fakeServices.ts` adds `?model=available|downloadable|downloading|unavailable|no-interface|fails` and `?settings=broken`; `prepareModel` fake reports 0.25, 0.62, 1 then resolves (or rejects for `fails`).
- Extension: `onboarding.html` input; service worker `chrome.runtime.onInstalled.addListener(({ reason }) => { if (reason === "install") void chrome.tabs.create({ url: chrome.runtime.getURL("onboarding.html") }); })`; `pages/settings.tsx` renders `SettingsPage` in the shell; panel `SettingsCard` gains a link "All settings" (NEW) opening `settings.html`.
- `SettingsPage(props: { settings: SettingsStore; scope: "website" | "extension"; model: Parameters<typeof useModelSetup>[0]; account: AccountProps })` composing `ModelCard`, `PrivacyGroup`, `AboutYouGroup`, `BehaviorGroup`, `PersonalContext`, `AccountData` (stubs rendering their H2 only); `OnboardingPage(props: { settings: SettingsStore; scope: "website" | "extension"; model: …; docketHref: string; installUrl: string | null })` stub.

- [ ] **Step 1: Failing tests.** `settingsStore.test.ts`: `parseSetting("aiMode","device-first ")` → `"device-only"`; `("cloudConsent",42)` → `"ask"`; `("ledgerDays","x")` → `"forever"`; `("location",{state:"WI",congressional:9,…})` → `congressional: null`; personal context of 600 chars → 500; legacy `localStorage.aiMode = "device-only"` reads `"device-only"` and a new write stays raw; `subscribe` fires on a `StorageEvent` for its key only; chrome adapter fires on `onChanged` area `local` only. `ledger.test.ts`: `prune` removes only older rows, returns the count, runs after a pending `append`; `retentionCutoff(30, new Date(2026,10,30))` = Oct 31 00:00 local; `"forever"` → null. `useDeviceSetting.test.tsx`: the three KEPT behaviours of today's hook. `useModelSetup.test.tsx`: Review Focus 3 cases. `personalContextBoundary.test.ts`: scans `packages`, `apps`, `functions` sources; the string `personalContext` appears only in `settings/*`, `onboarding/*`, `packages/ui/src/index.ts`, and tests. `routes.test.ts`: `/setup` → setup. `App.test.tsx`: `/settings` shows H1 "Settings" with Settings current; `/setup` renders no nav. `serviceWorker.test.ts`: reason `install` opens one tab; `update` opens none. `AiModeControl.test.tsx`: same accessible names and selection, now via ToggleButtonGroup; a disabled value cannot be chosen.
- [ ] **Step 2: Run** `npx vitest run packages apps/web/test apps/extension/test` — Expected: new tests FAIL; existing ones pass.
- [ ] **Step 3: Implement** the Interfaces block.
- [ ] **Step 4: Run** `pnpm test && pnpm typecheck && pnpm -r build && pnpm test:e2e` — Expected: all pass; `apps/extension/dist/onboarding.html` exists.
- [ ] **Step 5: Commit** `feat(settings): one device-settings store per copy, shared model-setup hook, ledger retention, settings and setup routes`.

### Task 2: Model card and Privacy and AI (the Must rows)

**Files:** `settings/ModelCard.tsx`, `settings/PrivacyGroup.tsx`; tests `packages/ui/test/{ModelCard,PrivacyGroup}.test.tsx`, `apps/web/e2e/settings-privacy.spec.ts`. **Consumes:** `useModelSetup`, `useDeviceSetting`, `SettingRow`, `AiModeControl`, `CloudConsentControl`, `retentionCutoff`, `Ledger.prune`, `REQUIREMENTS_URL` (move to `packages/ui` in Task 1 if the panel still owns it).

- [ ] **Step 1: Failing tests.** ModelCard: one test per status in "Four states" with its exact copy, the ProgressBar value (100 / 62 / indeterminate / 0) and its button; Check this device re-calls `getStatus`; Get the on-device model calls `prepare`; device-only vs device-first lines. PrivacyGroup: four rows with design labels, help and option order, PRD defaults pressed on an empty store; choosing "On-device only" writes `aiMode`; choosing 7 days writes `ledgerDays` and calls `prune` with `retentionCutoff(7, now)`; "Until cleared" never calls `prune`; Reading trail: Sync disabled with its note; website scope disables both and shows the website note; unreadable row presses nothing and shows "Could not read this setting.".
- [ ] **Step 2: Run** `npx vitest run packages/ui/test/ModelCard.test.tsx packages/ui/test/PrivacyGroup.test.tsx` — Expected: FAIL.
- [ ] **Step 3: Implement** with the inventory's measurements.
- [ ] **Step 4: Run** `pnpm test && pnpm typecheck && pnpm -r build` — Expected: PASS.
- [ ] **Step 5: e2e** (desktop 1360 × 900 and phone 375 × 812): `/settings?model=available` shows the design line; `?model=downloadable` → Get the on-device model → "62%" → "Getting the model ready" → design line; `?model=fails` → failure copy → Try again; On-device only persists across reload; keyboard: Check this device, then AI mode options in order. `pnpm test:e2e settings-privacy` — Expected: PASS.
- [ ] **Step 6: Against the design.** Screenshots `2a-settings-model-{available,downloading,unavailable,failed}.png`; compare with the Settings board of the rendered designs (URL in `mockups/README.md`) at 1360 × 1500, region by region, and measure: main max-width 980px, card padding 20px 24px, H2 17px 600, bar 8px `rgb(11, 107, 80)`, option 44px, pressed `rgb(227, 236, 255)`/`rgb(22, 59, 166)`. Mismatch rule as plan 0C Task 2 (copy not in the design and not NEW/KEPT, order, >2 px, wrong hex). Fix until none.
- [ ] **Step 7: Commit** `feat(settings): on-device model card and Privacy and AI rows, matching the design`.

### Task 3: About you, Behavior, Personal context

**Files:** `settings/{AboutYouGroup,LocationDialog,BehaviorGroup,PersonalContext}.tsx`; tests `packages/ui/test/{AboutYouGroup,LocationDialog,BehaviorGroup,PersonalContext}.test.tsx`, `apps/web/e2e/settings-about.spec.ts`. **Produces:** `locationLabel(l: Location | null): string` ("Wisconsin, WI-4", "Wisconsin", "Not set."; senate/assembly appended as "· Senate 7 · Assembly 21").

- [ ] **Step 1: Failing tests.** Rows and notes exactly as "Every setting" with D2a disabled values; Location help line = `Used to show your legislators. ${locationLabel}`; Change opens a Modal ("Your location" NEW; Selects "State", "U.S. House district", "State Senate district", "Assembly district", each with "Not set"; buttons "Cancel", "Save" NEW) and Save writes `location`; no `fetch` is called (spy). PersonalContext: label, chip, TextArea `rows={3}`, `maxLength` 500 with Description "Up to 500 characters." (NEW), D3a line; blur saves; 800 ms debounce saves once; paste of 5,000 chars → 500 + "Shortened to 500 characters."; status "Saved on this device." with `role="status"`; a failed save keeps the typed text and shows KEPT message; `console.error` is never called with the text (spy).
- [ ] **Step 2–4:** Run the four test files (FAIL), implement, run `pnpm test && pnpm typecheck && pnpm -r build` (PASS).
- [ ] **Step 5: e2e** both projects: set a location and reload; type context, reload, text kept; `page.on("request")` records no request during either. `pnpm test:e2e settings-about` — PASS.
- [ ] **Step 6: Against the design** (as Task 2): `2a-settings-about-*.png`; measure chip `rgb(11, 107, 80)` on `rgb(227, 244, 238)`, textarea padding 10px 12px, row gap 8px 24px.
- [ ] **Step 7: Commit** `feat(settings): About you, Behavior and personal context, stored on this device only`.

### Task 4: Account and data

**Files:** `settings/{AccountData.tsx,exportData.ts,deleteEverything.ts}`, `apps/web/src/account.ts`, `apps/extension/src/account.ts`; tests `packages/ui/test/{exportData,deleteEverything,AccountData}.test.ts(x)`, `apps/web/e2e/settings-account.spec.ts`.
**Produces:** `exportData(d: { settings: SettingsStore; ledger: Ledger; loadEntries(): Promise<DocketEntry[]>; now: Date }): Promise<string>` (JSON `{ exportedAt, settings, docket, privacyLedger }`, 2-space indent); `type DeleteResult = { kind: "done" } | { kind: "offline" } | { kind: "relogin" } | { kind: "failed" }`; `deleteEverything(d: { online: boolean; loadEntries; removeBill(id: string): Promise<void>; deleteUserDoc(): Promise<void>; deleteAccount(): Promise<void>; ledger: Ledger; settings: SettingsStore }): Promise<DeleteResult>` — order: offline → stop; remove every bill, then `users/{uid}`; any rejection → `failed`, nothing local touched; then ledger row, `settings.clear()`, `ledger.clear()`; then `deleteAccount` (`deleteUser(auth.currentUser)`; `auth/requires-recent-login` → `relogin`).

- [ ] **Step 1: Failing tests.** `exportData`: keys and order; includes `personalContext` (local file only). `deleteEverything`: each Review Focus 5 case returns its kind and touches local stores only when it should; call order asserted. `AccountData`: website signed-out vs signed-in copy; extension D8a copy and "Open on the web"; dialog copy; Cancel deletes nothing; every result's sentence.
- [ ] **Step 2–4:** FAIL, implement, `pnpm test && pnpm typecheck && pnpm -r build` PASS.
- [ ] **Step 5: e2e:** Export → download named `sidebar-my-data-2026-11-30.json`, parses; Delete → Cancel; Delete → confirm → docket shows "Everything was deleted." and an empty docket. PASS.
- [ ] **Step 6: Against the design** (as Task 2): `2a-settings-account.png`; danger button border and text `rgb(180, 35, 24)`; add `#B42318`/`#FFFFFF` to `packages/ui/test/contrast.test.ts` (the only shared-test edit; append one pair).
- [ ] **Step 7: Commit** `feat(settings): export my data and delete everything, with every outcome stated`.

### Task 5: Onboarding

**Files:** `packages/ui/src/onboarding/{OnboardingPage.tsx,steps.ts}`; tests `packages/ui/test/{onboardingSteps,OnboardingPage}.test.ts(x)`, `apps/web/e2e/onboarding.spec.ts`.
**Produces:** `type StepView = { state: "done" | "current" | "upcoming" | "blocked" | "skipped"; line: string; chip: string | null }`; `onboardingSteps(i: { status: ModelStatus | "checking" | "preparing" | "failed"; percent: number | null; aiMode: AiMode | null; skipped: boolean; scope: "website" | "extension"; installUrl: string | null }): [StepView, StepView, StepView, StepView]` — every string from "Four states"; current = first not-done step.

- [ ] **Step 1: Failing tests.** `onboardingSteps` for every status × scope × aiMode (device-only hides "Use cloud only instead"); D5a skipped; D7a label both ways. `OnboardingPage`: H1, intro, three cards (card 3 with the owner's chosen wording), four steps, footer; ProgressBar `aria-label` "Download 62 percent complete"; step 4 writes view, state and context; Skip setup and Go to my docket hrefs.
- [ ] **Step 2–4:** FAIL, implement, run all (PASS).
- [ ] **Step 5: e2e** both projects: `/setup?model=downloadable` → download to Done; `?model=unavailable`; `?model=no-interface`; `?model=fails` → Try again; D5a skip; at 375 px the cards stack and nothing overflows (`scrollWidth <= 375`); keyboard order: Skip setup, step buttons, toggle group, State, sentence, Go to my docket. PASS.
- [ ] **Step 6: Against the design** at 1360 × 1060: `2a-onboarding-{downloading,done,unsupported,failed,phone}.png`; measure H1 36px/1.15, card grid gap 16px, step border 2px `rgb(31, 79, 216)`, circle 36px, footer link 48px `rgb(16, 24, 40)`. Mismatch rule as Task 2. Load the built extension (`apps/extension/dist`) and confirm a fresh install opens `onboarding.html` once and step 3 says Done.
- [ ] **Step 7: Commit** `feat(onboarding): setup page with real model download, failure and unsupported states`.

### Task 6: Records, README and gap list

- [ ] **Step 1: Decision records**, next free numbers (`ls docs/decisions` first; other plans are adding records), one per D1–D8 as chosen, owner's format: Decision; Why this came up; Options (2–3, with cost, from above); What we chose and why (Tarik for D1–D8); What we gave up; How we'll know if this was right (checkable, e.g. D3: "a search of Firestore exports and ledger rows finds no personal-context text"); **What actually happened — left blank.** Jargon defined in one clause on first use.
- [ ] **Step 2: README.** "Privacy design": the website now has its own AI mode and consent (replace line 79); settings and personal context live on the device in each copy; Delete everything. "Setup for judges": `/setup` and the install-time onboarding tab. Model requirements stay as written (139, about 4 GB, 22 GB free). No change to "Where Firebase AI Logic runs" (no new call); say so in the commit.
- [ ] **Step 3: Learning log** dated entry: expected one settings page per computer; happened two copies, because a website cannot read an extension's storage and syncing would carry private text; now believe every settings screen must name which copy it changes. **"In my words:" left blank.**
- [ ] **Step 4: GAP-LIST and handoff:** phase 2 items done/open, screenshot paths, remaining design differences, the "Handed to later plans" list.
- [ ] **Step 5: Run** `pnpm test && pnpm typecheck && pnpm -r build && pnpm test:e2e` — PASS. **Commit** `docs: plan 2A decisions, README, learning log and gap list`.
- [ ] **Step 6: Ask the owner** before `firebase deploy --only hosting:web` and before packaging the extension. After a go-ahead, repeat the Task 2–5 design comparisons on `https://sidebar-law.web.app/settings`, `/setup` and in the reloaded extension, and record the results in the handoff.
