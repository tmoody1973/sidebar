# Learning log

Dated entries. Each answers: what we expected, what happened, what we now believe. Claude drafts the facts; Tarik writes the retros.

## 2026-11-28 — The on-device model only arrives through Google Chrome

- **Expected:** Any Chromium-based browser would run Chrome's built-in AI, since they share the same base.
- **Happened:** In another Chromium-based browser the model interface existed but reported "unavailable" ("GPU blocked", no model to download). In Google Chrome 158 on the same Mac it reported "downloadable", downloaded about 4 GB in about 3 minutes, and ran.
- **Now believe:** The interface comes with Chromium; the model comes only with Google Chrome. Sidebar must detect this and say "Sidebar needs Google Chrome" instead of failing quietly.

## 2026-11-28 — "On-device only" in the SDK is not a guarantee by itself

- **Expected:** Setting the Firebase SDK to "only on device" would make it impossible for a request to reach the cloud.
- **Happened:** Reading the SDK's code (version 3.1.0) showed that if Chrome's model interface is missing, the SDK sends the request to the cloud before it checks the "only on device" setting. A researcher found it in the code; Claude confirmed it in the installed files. It was not triggered in a live run.
- **Now believe:** The privacy promise has to be enforced by Sidebar's own code, with a check before every private call, not delegated to a setting.

## 2026-11-28 — A bill number alone does not identify a bill

- **Expected:** "H.R. 2" in an article could be looked up directly.
- **Happened:** The model correctly found "H.R. 2" in a real article, but in the current Congress H.R. 2 is an empty placeholder ("Reserved for the Speaker"). The article meant an earlier Congress's bill.
- **Now believe:** Every match needs its Congress or session worked out and a check that the record fits the article, or the card is not shown.

## 2026-11-28 — The first on-device read was slow

- **Expected:** A guess of "a few seconds" for the on-device model to read an article.
- **Happened:** 22 seconds to read 12,000 characters, and only 12,000 of the article's 30,000 characters fit.
- **Now believe:** Plain code should do the pattern-matching and the model should judge short snippets, which led to decision 002.

**In my words:**

## 2026-11-28 — One answer from the on-device model is not a decision

- **Expected:** Asking Gemini Nano once whether a bill matches a story would be enough, as long as the question was clear.
- **Happened:** In real Chrome the same question on the same story gave different answers on different runs (Wisconsin AB 722 was found in 2 of 3 runs; one prompt wording got 4 of 6 right). Asked to rank related bills and explain why in one go, it picked a loosely related bill and wrote a reason the bill did not support.
- **Now believe:** A decision that puts a bill in front of a reader should be asked more than once, with the answer order rotated, and disagreement should cost a card instead of creating one. The model should only choose; code should write anything the reader is told about the bill (decision 010).

**In my words:**

## 2026-11-28 — The SDK's hybrid mode does not do what its docs say on failure

- **Expected:** Firebase's docs say `PREFER_ON_DEVICE` tries the device and, if the on-device model cannot answer, retries in the cloud.
- **Happened:** In the installed `@firebase/ai` 3.1.0, `PREFER_ON_DEVICE` checks only whether the on-device model is available; if a device call then fails (for example, text too long), it throws and never tries the cloud. Separately, the first live cloud call was refused because the project's Gemini prepaid credit had run out — and the refused request, which had already sent 167 KB of public text, wrote no ledger row until that was fixed.
- **Now believe:** Read the SDK's code before trusting a documented fallback; choose the cloud mode explicitly when the device cannot do the job; and log every outbound request at the moment it is sent, not when it succeeds.

**In my words:**

