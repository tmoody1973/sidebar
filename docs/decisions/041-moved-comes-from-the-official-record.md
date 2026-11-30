# 041: "Moved" is read from the official record when the page opens, not stored

**Decision:** A watch's match is tagged "Moved" when the official record has an action dated after the day Sidebar found the bill, and "New" otherwise; nothing about it is stored.

**Why this came up:** The Topic watches design tags each match "New" or "Moved". Something has to decide which, for Congress and for Wisconsin, whose nightly index has no action dates.

**Options**
- **Compare the official record's latest action with the day the bill was found (chosen).** Works for both places and stores nothing extra. Cost: "Moved" here means any official action, while the docket's "Moved" means a change of stage.
- **Store each bill's stage and compare stages.** Cost: more stored data per match, and a stage stored from the index can disagree with the record.
- **Compare the index's "updated" date night to night.** Cost: Wisconsin bills would never show as moved.

**What we chose and why:** The first. Tarik approved the recommended option on 2026-11-30 (owner approval, all of plan 3a's decisions). Every word on the card still comes from the official record (rule 4).

**What we gave up:** One word, two slightly different meanings between the docket and the watches page.

**How we'll know if this was right:** A bill with a hearing after it was found shows "Moved", one with no new action shows "New", and a failed lookup shows "New" with a plain note.

**What actually happened:**
