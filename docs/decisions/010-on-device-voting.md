# 010: On-device decisions are votes, not single answers

**Decision:** Every on-device yes/no-style decision that can put a bill in front of a reader (does this official record match the story's bill number; is this bill related to a story with no number) is asked at least twice, with the answer choices listed in a rotated order each time. Two agreeing answers settle it; a split gets a third ask and the majority wins; no majority means "no". Cards for related bills say how many checks agreed.

**Why this came up:** Testing in real Chrome showed Gemini Nano's answers wobble from run to run on the same input: one bill was found in 2 of 3 runs, and one prompt wording got 4 of 6 right. A single answer decided whether a card appeared, so a wobble could show a wrong bill. Separately, asking Nano to rank and explain related bills in one call produced a reason the bill did not support.

**Options**
- **Ask once (before).** Fastest. Cost: whatever Nano says on that run decides what the reader sees.
- **Ask several times with rotated answer order and vote (chosen).** Adapted from AnyJev's "L0" method (Nokia Applied Research), which rotates the answer order to cancel the model's preference for whichever option comes first, and from the "reason, decide, enforce" split in *Beyond Text Generation* (dev.to, 2026-11-24). Cost: about one extra second per decision, sometimes two.
- **A cloud decision model, such as Google's Gemini Decision 1.** It returns real probabilities. Rejected: it is not in Firebase AI Logic (rule 1), and the questions contain article text, which must stay on the device (rule 2).

**What we chose and why:** Rotated voting, proposed by Claude and chosen by Tarik, who asked for it to be made visible to judges. Chrome's built-in model gives no probabilities, so agreement between asks is the only confidence signal available; it is counted, never estimated, and disagreement costs a card instead of creating one. Code, not the model, writes every reason shown on a related-bill card.

**What we gave up:** Speed (each decision takes two or three asks) and recall (a bill Nano wavers on is not shown, even when it was right). The panel shows "2 of 2 checks agreed", not a percentage, because a percentage would claim more than a vote of three can know.

**How we'll know if this was right:** `docs/qa/voting-eval.md` records, for the 21-article set, how many decisions needed a tie-break and how many wrong cards appeared. Zero wrong cards with the vote in place is the bar. First run (2026-11-28): 0 wrong cards across 19 bill-number stories; 56 on-device decisions, 1 tie-break. The low tie-break count suggests most earlier wobble came from changing prompts and search words between runs, which the vote does not cover.

**What actually happened:**
