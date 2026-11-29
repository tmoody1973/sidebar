# 012: The on-device summary speaks the article's language; the cloud summary stays English

**Decision:** When a story is in Spanish, Japanese, French or German, the bill card's plain-language summary is written in that language on the device. The cloud summary, used only after the reader agrees, stays English.

**Why this came up:** Sidebar reads stories from outlets like La Nacion (C6 in the article tests) and shows English summaries beside Spanish text. Chrome's Prompt API (the browser's interface to the on-device Gemini Nano model) can write English, Spanish, Japanese, French and German. A quick check on 2026-11-28 produced a Spanish summary in 3.4 seconds. The risk of getting it wrong: telling the cloud which language a reader reads in is a small piece of private context, and rule 3 allows only public text in cloud requests.

**Options**
- **English everywhere.** No change, no risk. Cost: readers of non-English stories get a summary in a different language from the story they're reading.
- **Match the article on the device, keep the cloud in English (chosen).** Cost: a reader on a device without the model gets an English summary, and if Chrome can't write the language, Sidebar quietly falls back to English.
- **Match the article in both.** Best for the reader. Cost: the cloud request would carry the article's language, which is private context beyond public bill text.

**What we chose and why:** Tarik chose on-device matching with an English cloud. The language is read from the page's own `<html lang>` tag, so no AI judgment is involved. The bill summary and the instruction stay English as input. Only the output language changes, so the official text the summary is based on is the same for every reader.

**What we gave up:** Readers without the on-device model see English. Pages with a missing or wrong `lang` tag get English. A failed non-English attempt costs one extra on-device call before the English one.

**How we'll know if this was right:** On the La Nacion story (C6), the card summary is in Spanish with the On-device badge, and the privacy ledger shows no cloud row. On an English story, the card reads exactly as before.

**What actually happened:**
