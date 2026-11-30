# 027: Each stage's date comes from the same rules that set the stage

**Decision:** The date under each stage on the Overview comes from code: it is the date of the earliest official action that marks that exact stage, and a stage reached without such an action says "Date not in the record" instead of borrowing another date.

**Why this came up:** The design puts a date under every stage ("Mar 4, 2026", "Nov 19, 2026"). Sidebar already decided which stage a bill is at by reading action codes and phrases. If the dates came from different logic, a stage label and its date could disagree. What was at stake: showing a wrong date on an official fact (rule 4: the model never supplies facts, and neither should a guess).

**Options**
- **One classifier for both (chosen).** Each action is classified once; the stage label and the stage dates read the same result. Cost: Wisconsin's "Committee" date is the referral date, because referral is what marks that stage today.
- **Dates only on Introduced and the latest stage.** Cost: middle stages show no date, unlike the design.
- **Committee dates from Congress.gov's committee activity feed.** Cost: a new outside request, a function change and redeploy, and federal bills only.

**What we chose and why:** Tarik approved the recommended option on 2026-11-30. The next stage shows "Not yet" (the design says "Not scheduled", which no source Sidebar reads can know).

**What we gave up:** A committee date that means "the committee reported it" for federal bills but "referred" for Wisconsin bills. Also "Not yet" is blunter than the design's wording.

**How we'll know if this was right:** For ten saved bills, every stage date on the page matches the date of an action on the official record, and no stage shows a date from a different stage.

**What actually happened:**
