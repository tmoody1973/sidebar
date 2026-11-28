# 006: The project needs Firebase's pay-as-you-go plan (Blaze)

**Decision:** Sidebar's Firebase project moves to Blaze, the pay-as-you-go plan, before the first Cloud Function is deployed.

**Why this came up:** The project's rules put the bill-data API keys in Cloud Functions (small programs that run on Google's servers), because the repository is public and anything inside an extension can be read. Firebase's documentation says "to deploy functions, your project must be on the Blaze pricing plan". The kickoff plan had assumed Blaze was optional.

**Options**
- **Move to Blaze.** No monthly fee; free quotas still apply (2 million function calls a month). Cost: once billing is linked, every cloud Gemini call is billed (Flash-Lite lists $0.30 per million input tokens and $2.50 per million output), Google usually asks for a prepayment, and budget alerts warn but do not cap spending.
- **Stay free and call the data APIs from the extension.** Cost: the API keys would sit in a public repo and in every installed extension, breaking a hard rule.
- **Stay free and use a different server.** Cost: leaves Firebase, which the hackathon scores.

**What we chose and why:** Blaze, accepted by Tarik after Claude read Firebase's pricing pages. Expected demo cost is cents to a few dollars, an estimate Claude built from the listed prices, not a measured number.

**What we gave up:** Free cloud Gemini on this project, and a hard spending ceiling. The app itself will limit cloud calls per user.

**How we'll know if this was right:** The bill for November and December 2026 stays under $10.

**What actually happened:**
