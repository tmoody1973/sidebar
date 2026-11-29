# 007: When a story names a lawmaker, search that lawmaker's own bills

**Decision:** For stories with no bill number, Sidebar also looks up the bills sponsored by any lawmaker the story names, and ranks those alongside the keyword search results.

**Why this came up:** Tarik picked two Roll Call stories that discuss a bill without citing its number. One is about a bill by Rep. Bill Foster. The Congress.gov API cannot search bills by keyword, so a topic-only search depends on GovInfo's search finding the right bill among many. A story that names the sponsor gives a much narrower and more reliable starting list.

**Options**
- **Keyword search only.** Simpler. Cost: weaker matches; the right bill may not be in the top results.
- **Add the lawmaker shortcut.** The on-device model also returns lawmakers named in the story; code fetches each one's sponsored bills from Congress.gov (or Open States for Wisconsin). Cost: one more Cloud Function, name matching, and a lawmaker's name leaving the device (shown in the ledger).
- **Ask the cloud model which bill it is.** Rejected: it would need the article text (rule 2) and would supply a fact (rule 4).

**What we chose and why:** The lawmaker shortcut, chosen by Tarik after Claude proposed it. It is cheap, precise, and uses official records only.

**What we gave up:** A lawmaker's name now leaves the device for these stories. When two members share a name, Sidebar returns nothing from the shortcut rather than guess.

**How we'll know if this was right:** On the Foster story (docs/qa/article-tests.md, E1), the correct bill appears among the related bills with a reason.

**What actually happened:**
