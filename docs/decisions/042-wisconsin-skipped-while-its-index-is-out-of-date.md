# 042: While Sidebar's Wisconsin index is out of date, the nightly check skips Wisconsin and says so

**Decision:** If the nightly index of Wisconsin bills (a copy of the official bill descriptions Sidebar searches) is more than 72 hours old, the nightly check skips Wisconsin for every watch and the watch's line says it was not checked.

**Why this came up:** Decision 025 says the Wisconsin index stops being used after 2026-12-03. Without it the check would have to search Open States once per watch per night.

**Options**
- **Skip Wisconsin and say so (chosen).** Cost: a Wisconsin watch quietly stops finding new bills, but the page says "Wisconsin not checked: Sidebar's Wisconsin index is out of date."
- **Search Open States live for each Wisconsin watch every night.** Cost: requests to the outside service grow with every reader.
- **Hide Wisconsin from the Where list.** Cost: the page no longer matches its design.

**What we chose and why:** The first. Tarik approved the recommended option on 2026-11-30 (owner approval, all of plan 3a's decisions). Creating a watch still lists current Wisconsin matches through the live fallback, so the reader sees something at once.

**What we gave up:** "Checked every night" is not true for Wisconsin while the index is stale.

**How we'll know if this was right:** After 2026-12-03 a Wisconsin watch says it was not checked, and its Congress matches keep updating.

**What actually happened:**
