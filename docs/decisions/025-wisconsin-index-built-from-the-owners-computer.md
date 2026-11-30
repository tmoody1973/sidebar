# 025: The Wisconsin index was built once from the owner's computer

**Decision:** Because the Wisconsin Legislature's website refuses requests from Google Cloud, Sidebar's Wisconsin index of bill descriptions was built once, by hand, from Tarik's computer on 2026-11-30, and the nightly cloud job is left to keep failing for Wisconsin until a lasting fix.

**Why this came up:** The index (decision 024) is built every night by a Cloud Function, a small program Google runs on a schedule. The federal half worked first time: 17,406 bills in about four minutes. The Wisconsin half failed on its very first request with HTTP 429 ("too many requests"), at 09:00 and again at 09:11 CST. It was not our pacing: it was request number one. The same walk from Tarik's computer worked twice that day, so the likely cause is that the Legislature's site limits or blocks the shared addresses Google Cloud uses. What was at stake: Wisconsin related-bill searches would fall back to the live search, with weaker matching, from the first night.

**Options** (Claude offered these to Tarik)
- **Build the Wisconsin index once from Tarik's computer (chosen).** The same tested code, run locally with his Google sign-in, writing straight to production. Cost: the index is good for 72 hours, then Sidebar stops using it; someone must rerun it by hand to keep it fresh.
- **Leave Wisconsin on the live search.** Nothing to maintain. Cost: Wisconsin related-bill searches keep today's weaker matching, and the day's work on the Wisconsin side is unused.
- **Run a nightly job on Tarik's Hetzner server** (a rented computer with its own address). Gives a lasting fix. Cost: a new always-on piece to build, secure and watch, with write access to the production database, and the deadline is close; Tarik's rules ask for approval before installing services on that box.

**What we chose and why:** Tarik chose the first option, on 2026-11-30 at 09:13 CST, to have Wisconsin in the index for the deadline. It ran at 09:15 CST: 259 pages, 13,379 lines, 6,826 repeats dropped, 0 unresolved, 2,725 bills in two chunks, read back and checked. A lasting fix (a nightly job from a non-Google address, or the Legislature's permission to fetch from Google Cloud) was put off until after the deadline.

**What we gave up:** Freshness and tidiness. The Wisconsin index is a snapshot from 2026-11-30 and stops being used 72 hours later; after that, Wisconsin searches use the live search, as they did before. The nightly job logs one error for Wisconsin every night until fixed, which makes the error log noisier and could hide a real failure. The federal index is unaffected. Wisconsin special-session bills are not indexed in any case.

**How we'll know if this was right:** On 2026-12-03 (72 hours later), check that Wisconsin related searches still work and that the ledger rows for them say "Open States", not the index. Before then, Wisconsin searches on the eleven test stories answer from the index, and the ledger rows say "Sidebar's index of the Wisconsin Legislature's subject index". Whether the manual build was worth it shows in how many Wisconsin bills the eleven stories find through the index compared with the live search.

**What actually happened:**
