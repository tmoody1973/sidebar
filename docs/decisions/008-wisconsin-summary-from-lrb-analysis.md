# 008: Wisconsin summaries come from the legislature's own analysis

**Decision:** When Open States has no summary for a Wisconsin bill, Sidebar's server copies the "Analysis by the Legislative Reference Bureau" section from the bill's public page on docs.legis.wisconsin.gov and uses it as the official summary.

**Why this came up:** Every Wisconsin card showed no summary, because Open States carries none for Wisconsin bills. Federal cards get one from the Congressional Research Service. Without a summary, a reader sees a bill's title ("Relating to: certain requirements related to data centers") but not what it does, and the on-device check that a bill matches a story has less to go on.

**Options**
- **Leave Wisconsin cards without a summary.** No work. Cost: half the demo's bills look thinner than the federal ones.
- **Copy the Legislative Reference Bureau analysis (chosen).** The legislature's nonpartisan drafting office writes a plain summary at the top of every bill. Cost: it depends on two fixed headings in a web page (a page scrape, meaning code that reads a page meant for people), so a redesign of the legislature's site would break it.
- **Summarize the full bill text with a model.** Cost: long, legal text; slower; and a model writing the summary is a step further from the official record (rule 4).

**What we chose and why:** The analysis, chosen by Tarik after Claude proposed it. It is official, public, already written for non-lawyers, and fetched by code. If the page cannot be read, the card simply shows no summary, as before.

**What we gave up:** Robustness: if the legislature changes its page layout, summaries silently disappear until the code is updated. Bills looked up before the change stayed cached for six hours without a summary.

**How we'll know if this was right:** Wisconsin cards in the test sheet (B3, B4, B5, D2) show a plain-language summary, and no card shows text that is not in the bill's analysis.

**What actually happened:**
