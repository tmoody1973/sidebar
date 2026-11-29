# 014: Ask about all bill numbers at once, but check each bill's title on its own

**Decision:** When a story cites several bills, Sidebar asks the on-device model one question about all the bill numbers ("is each of these a bill, and whose?"), but still asks about each bill's official title separately.

**Why this came up:** A story citing five Wisconsin bills took 30.7 s to read, against a goal of 15 s. Stopwatch entries for every step showed why: each bill got its own questions, one after another, and Chrome answers on-device questions one at a time. The same pattern had already been fixed for related bills (decision 013) by putting all the bills in one question. What was at stake here is bigger than speed: the title check is the last step before a reader sees a bill card. If it passes the wrong bill, Sidebar shows a wrong card, which is the one failure the product promises to avoid.

**Options**
- **Batch both steps: one question for all bill numbers, one vote for all titles.** Fastest (about 10 s for five bills). Cost: the model judges bills side by side, and may let one answer colour the others.
- **Batch only the bill-number question; keep one title vote per bill (chosen).** Cost: a story citing five bills still takes about 25 s.
- **Batch nothing.** Safest and slowest: 30 s for five bills.

**What we chose and why:** We built the first option, tested it on the full set of 25 test reads, and it showed a wrong card. On a story about a petroleum-reserve bill, the model answered "fits" for all three bills in the list, including an unrelated drug-pricing act that happens to share the number H.R. 44. Asked about that one pairing alone, with the original question, the model said "does not fit" three times out of three. So the list itself caused the error, and Tarik chose to go back to one title vote per bill. The bill-number question stays batched, in a shorter form: the model returns one word-choice per number (US bill, Wisconsin bill, other state bill, not a bill, unclear) as a plain list. That form was the fastest of three we measured (2.7 s for five numbers, against 7.2 s) and the only short form that read every number correctly.

Two findings along the way changed other code:
- The Firebase AI Logic SDK adds a field ("nullable": false) to every part of the answer format it hands to Chrome, and Chrome's model answers differently with it. One Wisconsin bill was read as a U.S. bill six times out of six with the field, and correctly six times out of six without it. Sidebar now removes that field for every on-device question.
- The model's guesses at "which Congress or session" were unreliable, and the code only ever trusted a guess when the story's own sentences contained that number. Code now reads the number from the sentences directly, and the model is no longer asked.

**What we gave up:** The 15 s goal for stories that cite many bills. Measured in Chrome on 2026-11-29: one- and two-bill stories read in 5–9 s, a story with three numbers in 12.7 s, and the five-bill story in 24.8 s (down from 30.7 s), of which 19.5 s is fourteen separate title questions. We also gave up the model's ability to infer a session the story only implies; those stories now rely on the story's date and the existing retry in the previous session.

**How we'll know if this was right:** On the 25-read test set, every story shows the same cards as before the change or a card the story's text supports, and the petroleum-reserve story never shows the drug-pricing act. One- and two-bill stories stay under 15 s. Checked on 2026-11-29: all 21 test stories showed exactly the cards they showed before the change. We also tested the related-bills judge (decision 013), which still puts several bills in one question, with lists of three related bills and one unrelated bill: the unrelated bill was judged "different" in 8 of 9 answers (once "same broad area", for a finance bill in a finance story), so that design stays, with this drift worth watching.

**What actually happened:**
