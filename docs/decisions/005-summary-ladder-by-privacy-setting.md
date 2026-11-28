# 005: Bill summaries follow the user's privacy setting

**Decision:** The bill page summarises the official summary on the device when it fits. When it is too long, users on the default setting are offered a cloud summary of the public text with consent, and users in on-device only mode are offered a slow on-device summary. The link to the official summary is always there.

**Why this came up:** The on-device model can read about 35,000 characters. Ordinary bills fit. Big, newsworthy bills do not: one official summary measured over 100,000 characters. Some state bills have no summary at all.

**Options**
- **Say so and link the official text.** Honest and private. Cost: the biggest bills get no plain-language summary.
- **Summarise piece by piece on the device.** Fully private. Cost: several minutes per big bill, and each extra step is another chance for an error.
- **Send it to the cloud model with consent.** Fast. Cost: it needs a consent prompt, App Check inside the extension, and paid billing.

**What we chose and why:** A ladder combining all three, chosen by Tarik after Claude mapped each persona to what they would want: the citizen and student would accept the cloud for public text; the journalist, staffer and lobbyist work in on-device only mode and would rather wait. It is also the clearest demonstration of hybrid AI for judges.

**What we gave up:** Simplicity. Only the first and last rungs (on-device when it fits; the official link always) are in the must-have. The cloud rung comes right after, and the slow on-device rung only if time allows.

**How we'll know if this was right:** No bill page ever shows an AI summary without a badge, and no on-device only user ever sees a cloud badge.

**What actually happened:**
