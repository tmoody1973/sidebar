# 004: Federal bills first; Wisconsin (and later other states) from Open States

**Decision:** Federal bill cards are built first from Congress.gov. Wisconsin follows right behind, using Open States (a public service that gathers legislative data from all 50 states), not the Wisconsin Legislature's own data feed. LegiScan is kept for searching bills by topic later, not as a backup.

**Why this came up:** A real request to Wisconsin's own feed returned a "status" that was out of date (a bill that had failed still showed as in committee), and no dates for actions. Showing a dead bill as alive is the kind of wrong fact the product must never show.

**Options**
- **Federal first, Wisconsin right behind.** The first working demo is federal-only for a few hours.
- **Both from the start.** The least reliable source sits on the critical path.
- **Federal only for the submission.** Loses "federal and Wisconsin in one view", one of the pitch's differences.

**What we chose and why:** Federal first, chosen by Tarik on Claude's recommendation. Tarik added the key idea: use Open States for Wisconsin and every other state. A test with his key returned the correct "failed" status and 77 dated actions. LegiScan, tested with his key, agreed on the same bill. Using both as live sources was rejected because two sources that disagree create a new way to show a wrong fact.

**What we gave up:** Data straight from the legislature for state bills (Open States is a middleman, though its links point to the legislature's own pages), and an immediate backup if Open States goes down. The 6-hour cache covers short outages.

**How we'll know if this was right:** Wisconsin cards for five demo bills match the legislature's own pages on stage and last action date.

**What actually happened:**
