# 024: Related bills are found in an index built each night from official descriptions and subject headings

**Decision:** Instead of asking the official sources to search the full text of bills, Sidebar builds its own index every night from two things the legislatures already publish: a plain-language description of each bill and the subject headings it is filed under. A story's search phrases are matched against that index.

**Why this came up:** After decisions 022 and 023, related bills were found far more often and unrelated ones were rare, but many real bills were still missed. On eleven test stories, 5 of 55 bills a person had marked as squarely on-topic were shown; stories on school funding and the farm bill found nothing. The cause is words: a story says "ACA premiums", the law says "premium tax credit", and a search of formal titles and bill text does not connect them. The usual answer is embeddings (numbers that capture a text's meaning, so that similar meanings land near each other). Tarik asked that we first confirm embeddings are available through Firebase AI Logic, the one service every model call must go through. Google's documentation says they are not. Sending a story's text to another embedding service would also break the rule that article text stays on the device unless the reader sends it.

**Options**
- **Index the legislatures' own descriptions and headings (chosen).** Congress publishes, in bulk and daily, a policy area, subject terms and a plain-language summary for each bill. The Wisconsin Legislature publishes a subject index in which its staff describe every bill in a line of plain English under official headings. Cost: a nightly job, a stored copy that can be up to a day old, and code that depends on the layout of two official sites.
- **Allow a small embedding model that runs in the browser.** True meaning-based search with the article never leaving the device. Cost: it breaks "Firebase AI Logic only", a rule set because the hackathon checks for it; every reader downloads a few hundred megabytes; the same model must run on the server each night.
- **Stop at the current search.** Cost: the misses stay.

**What we chose and why:** Tarik chose the first option on 2026-11-30, after the documentation check. Real requests the same day confirmed both sources are reachable without a key and refreshed daily. Claude designed the rest: the index holds only public record text; the server still receives only search words and member ID numbers; a heading that matches gives a reason code can state as a fact ("The Wisconsin Legislature files this bill under “Public utility”"); and the on-device model picks a policy area from the official fixed list, the kind of fixed-choice question it answers well.

**What we gave up:** Matching by meaning. If neither the description nor the headings share a word with the story's phrases, the bill is still missed. The index is a day behind the official record. And two scrapers now need to keep working: when a site changes its layout, the nightly build fails and the search falls back to the slower live search until it is fixed.

**How we'll know if this was right:** The same eleven stories are run again, on the device and in the cloud. More of the 55 on-topic bills are shown than the 5 shown before; the school-funding and farm-bill stories show at least one bill a person would accept; clearly unrelated bills stay at 1 or fewer; and a search is not slower than before.

**What actually happened:**
