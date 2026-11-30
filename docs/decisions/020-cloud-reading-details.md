# 020: How cloud reading asks, counts, switches off, and when it is offered

**Decision:** Sidebar asks for consent before every step that would send article text to the cloud, counts one "article text sent" in the privacy ledger for each approval, ships with an "On-device only" switch that turns every cloud feature off, and offers cloud reading in all four situations where the on-device model cannot be used.

**Why this came up:** Decision 015 said Sidebar may read an article with the cloud model when the on-device model is not ready, after a consent prompt that is shown every time. Writing the build plan showed four things it left open, and each one changes what the reader is promised. If we guessed wrong, the product could send article text on the strength of a click the reader thought meant something smaller, or show a ledger total that no longer means what it says.

**Options and what we chose**

1. **One consent per article, or one per step?** Reading an article and then clicking "Look for related bills" are two separate sends of article text.
   - One approval per article: fewer prompts. Cost: the first prompt must describe a second send that may never happen, and one click approves more.
   - **Ask again for each step (chosen by Tarik).** Cost: two prompts on an article where the reader uses both steps.

2. **What does "article text sent" count?** One cloud read is several model calls behind the scenes.
   - Count every call: most literal. Cost: one read of a three-bill story could add seven or more, and the number stops meaning "how many times I agreed".
   - **Count one per approval (chosen by Tarik).** Every call is still listed in the ledger; the calls of one approved step are tied together and counted once. Cost: the total undercounts individual model calls on purpose.

3. **The off switch.** "On-device only" mode is supposed to remove the cloud buttons, but the Settings screen where it lives was planned for a later phase.
   - Ship cloud reading first and the switch later. Cost: for a while, no reader could turn it off.
   - **Build the switch now (chosen by Tarik),** as a small "AI mode" control opened from the panel's footer, taken from the Settings design. Cost: a piece of Settings arrives early and will be folded into the full page later. It governs the extension only; the website is a separate site and gets its own control with its Settings page.

4. **Where cloud reading is offered.** The rule named two situations: the model is still downloading, or the computer cannot run it.
   - Only those two. Cost: a reader who has not started the download, or who is not on Google Chrome, has no way to read at all.
   - **All four (chosen by Tarik):** downloading, not downloaded yet, cannot run it, and not Google Chrome. Cost: the cloud option is visible in more places, so the rule's wording was widened to match.

Two more calls were made by Claude while planning, and are checked by tests and measurements, not by trust:

- **The reading logic moves into a part of the code that cannot reach any model.** The on-device path and the cloud path both plug into it. This keeps one copy of the prompts and voting rules, and keeps the on-device file free of any cloud code. Cost: a refactor of the most sensitive file in the product, so the full 25-story test set must show identical results afterwards.
- **The cloud model judges all of a story's bills in one question per round.** The project allows each reader 10 cloud calls a minute, and asking about each bill separately (as the on-device model does) would need 16 for a five-bill story. With one question per round, a read is at most 7 calls and usually 3. Cost: this is the approach that once produced a wrong card on the on-device model (decision 014). It ships only if the 25-story set, read through the cloud, shows no wrong card. The fallback is one bill per question with a higher quota. (As first written, this said "no card the on-device baseline does not have". Two runs on 2026-11-29 showed three cards the baseline lacked and no wrong ones: each of the three is named by number in its story and matches the official record, so the on-device model had been missing them. A baseline is not an answer key. Tarik ruled the same day that the test is wrong cards, not extra ones.)

**What we gave up:** Fewer prompts; a ledger total that counts every call; a simpler first release without a settings control; and a narrower, easier-to-audit list of situations in which article text may leave the device.

**How we'll know if this was right:** On a computer without the on-device model, one approval produces a bill card and raises "Article text sent" by exactly one; clicking "Look for related bills" asks again and raises it by one more. With "On-device only" selected, no cloud button appears anywhere in the extension and no cloud call is made. On a computer with the model, nothing changes and the total stays where it was. The 25-story set read through the cloud shows no wrong card. Checked on 2026-11-29, twice: 0 wrong cards in 50 cloud reads, 22 stories identical to the on-device result, 3 with one extra card each, all three verified against the story and the official record (AB 457, H.R. 2806, H.R. 1). The unrelated act that shares the number H.R. 44, which the on-device model once passed when judging a list, did not appear.

**What actually happened:**
