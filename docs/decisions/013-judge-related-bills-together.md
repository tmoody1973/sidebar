# 013: Judge all candidate bills in one on-device question

**Decision:** When a story has no bill number, the on-device model now judges all the candidate bills (up to four) in a single question per vote, instead of holding a separate vote for each bill.

**Why this came up:** The search for related bills took 24.7 s on a freshly restarted Mac, against a goal of 20 s. Timing marks (stopwatch entries for every step) showed 13.6 s of that went to judging: four bills, two or three questions each, one after another. Two measurements on 2026-11-29 ruled out the easy fixes. Chrome answers on-device questions one at a time (four questions in a row took 5.28 s, four at once also took 5.28 s), and about 0.9 s of every question is a fixed cost, however short the text. So the only real saving was asking fewer questions. What was at stake: the judging step is what keeps an unrelated bill off the reader's screen, so a faster version that picks worse bills would be a step backwards.

**Options**
- **Keep one vote per bill and accept the time.** No accuracy risk. Cost: about 25 s from the click to the answer.
- **Judge fewer bills (three instead of four), or send a shorter part of the story.** Small savings of 2–4 s each, so still over 20 s. Cost: a relevant fourth bill may never be judged, and the model sees less of the story.
- **Judge all bills in one question (chosen).** The story is sent once, followed by "BILL 1 … BILL 4", and the model answers for each bill. Cost: the model could mix up bills in a list, which is exactly the kind of wrong match Sidebar promises to avoid.

**What we chose and why:** Tarik chose the single question. The voting rule did not change. Answer choices are still rotated between asks. A bill is settled when two answers agree. A third ask covers only the bills still in dispute. No majority still counts as "different", so a miss is preferred to a wrong card. Code still decides what is shown and writes every reason from official facts (rule 4).

**What we gave up:** Each bill is no longer judged in isolation; the model reads them side by side. A list also makes each question longer (3–4 s instead of about 1.4 s). The prompt wording was tested on single bills (2026-11-28) and is only lightly re-tested as a list.

**How we'll know if this was right:** On the two related-bills test stories, the result matches the old per-bill voting: E1 shows H.R. 10230 as "same subject area" with 2 of 2 checks agreeing, and E2 shows no match out of 4 bills checked. Checked in Chrome on 2026-11-29 (two runs each): both matched, and judging fell from 13.6 s to about 7 s. Still to watch: whether a story with two genuinely related bills gets both, and the topic-finding step (12–15 s), which now dominates the time.

**What actually happened:**
