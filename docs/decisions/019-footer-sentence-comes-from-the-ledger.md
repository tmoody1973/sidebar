# 019: The "what was sent" sentence is built only from the privacy ledger

**Decision:** The one-line summary at the bottom of the panel ("Sent from this page: …") is written by code from the privacy ledger's own rows for that read, and from nothing else.

**Why this came up:** The designs put a short sentence under every result saying what left the device. The first build wrote that sentence from two sources: the ledger (the list Sidebar keeps of every request it sends) for bill numbers, and the search step's own result for topic keywords. Review and a check in Chrome found three ways the sentence could be untrue. It listed keywords as sent when the search never ran. It said "Nothing has been sent." after a search had failed, although the request had gone out. And it said "topic keywords only" when the search had also sent the ID numbers of lawmakers named in the story. What was at stake: this sentence is the privacy promise most readers will actually read. If it can disagree with the ledger, neither can be trusted.

**Options**
- **Keep two sources and patch each case.** Smallest change. Cost: every new kind of request needs its own patch, and the next gap is found by a reader, not by us.
- **Build the sentence only from ledger rows (chosen).** The ledger row for a search already holds the exact keywords and lawmaker IDs sent. Cost: the sentence now depends on the exact wording of those rows, so changing a row's wording can quietly break it.
- **Drop the sentence and show only the "View privacy ledger" link.** Cannot be wrong. Cost: the designs lose their plainest privacy statement, and most readers will never open the ledger.

**What we chose and why:** Claude made the call during the build, under the standing rule that every outbound request is logged: one source of truth, so the summary cannot say something the ledger does not. Two additions follow from it. While a search is still running, the sentence is hidden and only the ledger link shows, because the row is written during that time. And when lawmaker IDs were sent, the sentence says so ("topic keywords (…) and 2 lawmaker IDs") in place of "only". A final review of the whole change added three more rules. If the sentence meets a ledger row it cannot read, it says "Sent from this page: see the privacy ledger." and never falls back to "Nothing has been sent." If a card's summary was written by the cloud model, it adds "The public summary was sent to the cloud." And "this page" means everything sent for the page, so a retry keeps the earlier rows. Three of these wordings are not in the designs (the lawmaker IDs, the cloud summary, the fallback); Tarik may want different words.

**What we gave up:** The exact footer wording of the state designs, which say "topic keywords only." with no list and no mention of lawmaker IDs. We also took on a fragile link: the sentence reads the ledger's text, so the two must change together. Tests use the real row wording to catch that.

**How we'll know if this was right:** For any read, the footer never names less or more than the ledger rows written during that read. Checked in Chrome on 2026-11-29: a one-bill story shows "the bill number only"; a story with no bill number shows "Nothing has been sent." until the reader starts a search, then "topic keywords (Section 702, Warrant requirement, Privacy concerns) and 2 lawmaker IDs", matching the ledger row; a blocked lookup still shows "the bill number only"; an offline read shows "Nothing has been sent."

**What actually happened:**
