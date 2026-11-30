# 037: "Use cloud only instead" in onboarding changes nothing that is saved

**Decision:** On the setup page the button marks the model step "Skipped" for that visit and says "Sidebar will ask you before each article is read in the cloud." It saves no preference.

**Why this came up:** A reader whose computer cannot run, or has not downloaded, the on-device model may not want to wait. Decisions 015 and 020 allow reading an article in the cloud only with a consent prompt every single time, never saved. What was at stake: a saved "cloud preferred" flag would drift toward a standing permission for article text.

**Options**
- **No stored effect (chosen).** The button changes nothing durable. Chrome may keep downloading.
- **A stored flag that stops the panel offering the download first.** New state in the panel's no-model screens, and still one consent per article.

**What we chose and why:** Tarik chose the first option (owner approval, 2026-11-30). Saving consent as "Always allow" for articles was ruled out by the hard rules.

**What we gave up:** The button is a statement of intent, not a setting.

**How we'll know if this was right:** After pressing it, no setting changes (the onboarding test asserts nothing is written), and the panel still asks before each cloud read.

**What actually happened:**
