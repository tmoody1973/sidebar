# 036: The reader's view and location are kept on the device, not in the account

**Decision:** View (Citizen, Journalist, Student) and location (state and districts the reader types) are saved in each copy's device settings and never in the account database.

**Why this came up:** The product spec said location and view should sync with the account. The database rules allow an account document with one field (when it was created) and no updates. What was at stake: a district is a political signal, and putting it in the cloud would be a privacy cost the designs never asked for.

**Options**
- **Device only, like every other setting (chosen).** Not synced across computers; the product spec's line is overruled.
- **Account fields, per the spec.** A database-rules change and deploy, a district stored in the cloud, and the website and extension may be different accounts anyway.

**What we chose and why:** Tarik chose the first option (owner approval, 2026-11-30).

**What we gave up:** Syncing across computers. The reader enters a location once per copy.

**How we'll know if this was right:** No account document or database export contains a view or a district.

**What actually happened:**
