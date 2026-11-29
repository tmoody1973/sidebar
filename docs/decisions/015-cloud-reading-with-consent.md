# 015: A reader can choose to have an article read in the cloud

**Decision:** When the on-device model is still downloading, or the computer cannot run it, Sidebar offers to read the article with the cloud model instead, after a consent prompt that is shown every time.

**Why this came up:** The designs for two states ("Model still downloading" and "Device not supported") show the buttons "Use cloud for this article" and "Continue with cloud". The code never offered them, because rule 2 said article text never leaves the device. So on any computer without the on-device model, Sidebar was a dead end. What was at stake: Sidebar's central promise is that your reading stays private, and this choice changes that promise.

**Options**
- **Keep article reading on the device only.** The promise stays simple: "your article never leaves your computer". Cost: Sidebar does nothing on computers that cannot run the on-device model, including a judge's or a reader's older laptop.
- **Offer cloud reading with consent each time (chosen).** Sidebar works on any computer. Cost: the promise becomes "never leaves your computer unless you say so", and the ledger's "Article text sent" count can be above zero for readers who choose it.
- **Offer cloud reading and remember the choice.** Fewest prompts. Cost: one click could send every later article to the cloud without the reader noticing.

**What we chose and why:** Tarik chose to follow the design. He pointed out that falling back to the cloud when the device cannot do the job is what hybrid inference (using a small on-device model first and a larger cloud model when needed) means. The consent is asked for every article and cannot be saved as "always", so no article leaves the device by habit. The prompt says the article's text will be sent, and the privacy ledger records it as article text sent.

**What we gave up:** The absolute form of the privacy promise, and the guarantee that the "Article text sent" total is always zero. The code also loses a simple safety property: until now, no code path at all could send article text to the cloud.

**How we'll know if this was right:** On a computer without the on-device model, a reader can get a bill card after one clearly worded consent. On a computer with the model, nothing changes and "Article text sent" stays at zero. The ledger shows one "article text sent" row for every cloud read and none otherwise. "On-device only" mode removes the buttons.

**What actually happened:**
