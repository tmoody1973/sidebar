# 043: Topic watches have limits

**Decision:** Ten watches per account; one to five phrases of at most 40 characters each; at most ten matches listed per watch; twenty watch creations per account per day.

**Why this came up:** Every watch is stored data and a nightly search. Without limits one account could grow the nightly job without bound.

**Options**
- **Ten watches, five phrases, ten listed matches, twenty creations a day (chosen).** Cost: a heavy user hits the ceiling and must delete a watch.
- **One watch per account (the earlier plan's smallest version).** Cost: too small for the page the design shows.
- **No limits.** Cost: the nightly run time and the stored data have no ceiling.

**What we chose and why:** The first. Tarik approved the recommended option on 2026-11-30 (owner approval, all of plan 3a's decisions). The 40-character phrase limit is the related search's own limit.

**What we gave up:** Unlimited watching.

**How we'll know if this was right:** An eleventh watch is refused with "You have 10 topic watches. Delete one to add another.", and the nightly check finishes well inside its 30-minute limit.

**What actually happened:**
