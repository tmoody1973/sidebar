# 009: Lawmaker names are matched on the device, not on the server

**Decision:** Sidebar ships a list of the current members of Congress inside the extension and matches a lawmaker named in a story to a member ID on the device. Only the ID (for example F000454) is sent to the server. This replaces the server-side matching in decision 007.

**Why this came up:** The lawmaker shortcut (decision 007) needs to turn "Rep. Bill Foster" into Congress.gov's member ID. Decision 007 planned to do that on the server, which meant the lawmaker's name, taken from the article, would leave the device.

**Options**
- **Match on the server with Congress.gov's member list (the plan).** Official source. Cost: a name from the article leaves the device, and the server needs a cached copy of the list.
- **Bundle the public congress-legislators list and match on the device (chosen).** A build script trims the public-domain data to 539 members (ID, names, nickname, chamber, state). Cost: the list goes stale when members change, so the script must be rerun before each release and after January 3, 2027, when the 120th Congress is sworn in. The data is community-maintained, though every ID is checked when Congress.gov is asked for that member's bills.
- **Wikipedia's member lists.** Rejected: not an official record, and the 120th Congress list holds members-elect whose races may still change.

**What we chose and why:** The bundled list, chosen by Tarik. Names never leave the device, matching is instant and works offline, and nicknames ("Dick Durbin") match. When two members share a name and the story does not say which, Sidebar uses neither.

**What we gave up:** Freshness. A member who joins mid-session is unknown until the list is rebuilt. The 120th Congress is not included yet. The extension is about 66 KB larger.

**How we'll know if this was right:** On the Foster story (E1), the ledger shows "Member IDs: F000454" and no lawmaker name, and Foster's bills appear among the candidates.

**What actually happened:**
