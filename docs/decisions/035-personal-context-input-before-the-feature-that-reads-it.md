# 035: The personal context text box exists now, saved on this device only, before anything reads it

**Decision:** Settings and onboarding both have the personal context box. What a reader types is saved on their computer and nothing uses it yet.

**Why this came up:** "What this means for you" (explaining a bill in the reader's own terms) is a later feature. The designs already show the box. Private text is the most sensitive thing Sidebar could hold, and the hard rules say it never leaves the device and has no cloud exception. What was at stake: storing private text that nothing reads yet.

**Options**
- **Build the box now, with the line "Sidebar does not use this yet. When it does, it stays on this device." (chosen).** Private text is stored that nothing reads; the reader can empty it, and Delete everything clears it.
- **A labelled placeholder with no box.** The designed box and the onboarding field are missing until the feature plan.

**What we chose and why:** Tarik chose the first option (owner approval, 2026-11-30). A test scans the source and fails if the key appears anywhere except the settings and onboarding code, in a ledger row, or in a log call.

**What we gave up:** Some stored text with no use yet. The box is capped at 500 characters.

**How we'll know if this was right:** A search of the database exports and the privacy ledger finds no personal-context text. The boundary test stays green.

**What actually happened:**
