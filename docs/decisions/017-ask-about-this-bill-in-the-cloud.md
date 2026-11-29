# 017: "Ask about this bill" sends the reader's question to the cloud, with consent

**Decision:** When a reader types a question on a bill page, Sidebar sends that question and the public bill text to the cloud model, after a consent prompt that shows exactly what will be sent.

**Why this came up:** The bill page design has an "Ask about this bill" box with the badge "Cloud, with your consent", and the ledger design shows the row "Public text of AB 50 and your question. You approved this." But rule 2 said anything the reader writes stays on the device. What was at stake: a question can reveal something about the person asking it, and full bill texts are too long for the on-device model to answer from.

**Options**
- **Cloud with consent (chosen).** Good answers on long bills. Cost: the reader's own words leave the device, once per question, by their choice.
- **On-device only.** The question never leaves the computer. Cost: answers come from the short official summary only, and are weak or missing for long bills.
- **On-device first, cloud when the bill is too long.** Most private in most cases. Cost: two behaviours behind one button, and more to build and test.

**What we chose and why:** Tarik chose the design as drawn. The reader types the question in order to ask it, the prompt names what is sent, the ledger records it, and "On-device only" mode hides the feature. The reader's personal context and interest profile are never included.

**What we gave up:** The rule that nothing the reader writes ever leaves the device. A question such as "does this affect renters with a disability?" tells Google's model something about the reader.

**How we'll know if this was right:** Each question produces one consent prompt and one ledger row that names the bill text and the question. With "On-device only" on, the box is not shown. No request ever carries the personal-context text.

**What actually happened:**
