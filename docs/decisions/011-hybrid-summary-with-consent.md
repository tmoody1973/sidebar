# 011: Hybrid inference for public summaries only, and only after the reader says yes

**Decision:** Plain-language summaries of a bill's public official summary run on the device when they can. When the summary is too long for Gemini Nano, or the browser has no Nano, the bill page asks the reader before sending that public summary to Google's cloud model. Everything that contains what the reader is reading stays on the device.

**Why this came up:** Sidebar is an entry for a hybrid-AI hackathon, and until this change nothing in it called the cloud. Long official summaries (H.R. 1's is 167,166 characters, against an on-device limit of 24,000) and browsers without Nano (the website on Safari or a phone) left readers with no summary at all.

**Options**
- **Stay on-device only.** Simplest and most private. Cost: no summary for long bills or for most website visitors, and no hybrid inference to show.
- **Cloud fallback for public text, after consent (chosen).** Cost: a consent step, an App Check route for the extension (a server function that issues tokens), and a small per-call Gemini bill.
- **Send everything to the cloud when Nano is missing.** Rejected: article text and the reader's choices would leave the device (rule 2).

**What we chose and why:** Consent-gated hybrid on public text, chosen by Tarik ("build hybrid next … it's what the hackathon judges on"). The split follows the data: private input is device-only; public official text is device-first with a cloud fallback the reader approves. Badges and the privacy ledger come from the SDK's own report of where each call ran, and a refused cloud request is still logged.

**What we gave up:** Some readers see a consent card instead of an instant summary. Anonymous accounts can be created freely, so the cloud cost ceiling is the per-instance token cap and the Gemini spending cap, not the per-account limit. Reading the SDK showed `PREFER_ON_DEVICE` does not retry in the cloud after a device failure, despite its documentation, so long summaries use `ONLY_IN_CLOUD`.

**How we'll know if this was right:** On the extension and the website, H.R. 1 shows the consent card, then a Cloud-badged summary, with a ledger row naming the public summary and its length; a short summary with Nano ready shows On-device and no consent card. Both cloud paths passed on 2026-11-28.

**What actually happened:**
