# 002: Find bill numbers with code, then have the on-device model check each one

**Decision:** Plain code scans the whole article for bill-number patterns ("H.R. 123", "AB 50"), and the on-device model (Gemini Nano) only judges the sentence or two around each hit.

**Why this came up:** The first real test of Nano reading a news article took 22 seconds, could only read 12,000 of the article's 30,000 characters, and put things that are not bill numbers ("SAVE America Act") in the bill-number field. It also found "H.R. 2" correctly, but the article meant an earlier Congress's H.R. 2. A wrong bill on screen is the worst failure this product can have.

**Options**
- **Code finds, model checks.** First card in about a second, and code never invents a number. Cost: references with no recognisable pattern are missed, and the model's job looks smaller to judges scoring "use of AI".
- **Model reads the whole article.** The biggest role for AI. Cost: 20 to 60 seconds per article, and long articles must be read in pieces.
- **Both at once.** Fast cards from code while the model reads in the background. Cost: the most to build, and results that change after they first appear.

**What we chose and why:** Code finds, model checks. Chosen by Tarik on Claude's recommendation. A bill number has a fixed shape, which is a pattern problem, not a language problem. The model is kept for what only it can do: judging context, and (next) finding the issues in stories that cite no bill at all.

**What we gave up:** Coverage of unusual phrasings, and a little of the "AI does everything" story.

**How we'll know if this was right:** In the 20-article test, zero wrong bills, and the first card appears in under three seconds on articles that cite a number.

**What actually happened:**
