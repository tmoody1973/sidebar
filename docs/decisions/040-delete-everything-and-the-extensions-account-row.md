# 040: "Delete everything" removes this account's saved bills and account record, then this copy's device data, then the sign-in itself; the extension shows "Open on the web" instead of a Google sign-in

**Decision:** The button deletes, in this order: the saved bills and the account record in the database, this copy's settings and privacy ledger, and finally the sign-in account. Every outcome has a plain sentence.

**Why this came up:** The button's name promises everything. The website and the extension can share an account (after "Open on the web"), so deleting it affects both. Deleting a sign-in account needs a recent sign-in. What was at stake: a half-deleted state the reader cannot understand.

**Options**
- **Delete the account's data, then this copy's data, then the account (chosen).** One more undesigned sentence, and a Google user may be asked to sign in again before the account itself goes.
- **Device data only.** The bills and the account stay in the database, and the button's name is untrue.

**What we chose and why:** Tarik chose the first option (owner approval, 2026-11-30). The local data is cleared only after the database deletes succeed. If the sign-in is too old, the reader is told their data is gone and to sign in again to remove the account itself. Tests use fakes only.

**What we gave up:** A single all-or-nothing deletion. The steps can stop in the middle, and the page says where.

**How we'll know if this was right:** With fakes: offline, a rejected bill and a stale sign-in each give their own sentence, and the device data is cleared only when it should be.

**What actually happened:**
