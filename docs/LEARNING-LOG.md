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
