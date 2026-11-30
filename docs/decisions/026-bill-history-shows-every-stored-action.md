# 026: The History tab shows every action Sidebar already stored

**Decision:** The History tab lists every official action held in the saved bill record, newest first, with exact duplicates (same date and same words) shown once, and says so plainly when a federal bill holds exactly 250 actions, the most Sidebar asks for.

**Why this came up:** The design shows a full action history for each bill. We feared this meant a new request to Congress.gov and a redeploy of the cloud functions (small programs Google runs for Sidebar). What was at stake: a risky server change days before the deadline, for a tab few readers open.

**Options**
- **Show everything already stored (chosen).** Wisconsin records hold every action; federal records hold up to 250. Cost: a long bill makes a long list, and a federal bill with more than 250 actions is cut, which the tab states.
- **Show the 20 most recent with a "Show all actions" button.** Cost: one more control and state that the design does not show.
- **Fetch every page from Congress.gov.** Cost: a change to the lookup function, more outside requests per lookup, and a redeploy, for bills that almost never pass 250 actions.

**What we chose and why:** Tarik approved the recommended option on 2026-11-30 (Claude's recommendation, owner's approval). Reading the lookup code first showed it already asks for 250 actions and keeps them all, so no server change was needed.

**What we gave up:** Exactness for the rare federal bill with more than 250 actions: those show the newest 250 and a line that links the official record.

**How we'll know if this was right:** Open ten saved bills; for each, the number of rows equals the official record's action count minus visible duplicates, and no bill shows the 250 line unless its official record has more than 250 actions.

**What actually happened:**
