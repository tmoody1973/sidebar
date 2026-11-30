# 040: "Delete everything" removes this account's saved bills and account record, then this copy's device data, then the sign-in itself; the extension shows "Open on the web" instead of a Google sign-in

**Decision:** "Delete everything" removes this account's saved bills and account record, then this copy's device data (settings and privacy ledger), then the sign-in account itself. A Google user whose sign-in is too old is asked to confirm with Google (a popup) and the account delete is tried once more; an anonymous account that cannot be removed is left empty and the reader is told so. The extension shows "Open on the web" instead of a Google sign-in.

**Why this came up:** The button's name promises everything. The website and the extension can share an account (after "Open on the web"), so deleting it affects both. Deleting a sign-in account needs a recent sign-in, and an anonymous account has no way to sign in again. What was at stake: a half-deleted state the reader cannot understand, or a sentence that says something untrue about what was deleted.

**Options**
- **Delete the account's data, then this copy's data, then the account, with a sentence for every place it can stop (chosen).** More outcomes to write and test, and a Google user may see a confirmation popup.
- **Device data only.** The bills and the account stay in the database, and the button's name is untrue.

**What we chose and why:** Tarik chose the first option (owner approval, 2026-11-30); review rounds then fixed what was built. The order is: saved bills (each writes its own ledger row), one ledger row for the deletion request, the user record, then this copy's settings and ledger, then the account. This computer's data is cleared only after the database deletes succeed. If the sign-in is too old: a Google user is asked to confirm with Google and the delete is retried exactly once (that request is written to the ledger after it was cleared, so one row survives, and the sentences say so); an anonymous user is told "An empty anonymous account remains; it holds no data." because there is nothing to sign in to. Each failure point has its own sentence: nothing deleted; some bills may be deleted and this computer untouched; the account's data gone but this computer's data possibly not fully cleared; everything gone but the account itself; Google's confirmation not completed; offline; and an unknown error that says Sidebar cannot tell how far it got. Tests use fakes only.

**What we gave up:** A single all-or-nothing deletion. The steps can stop in the middle, and the page says where. One ledger row can survive the clearing when Google is asked to confirm. A Google user sees a popup.

**How we'll know if this was right:** With fakes: offline, a rejected bill, a stale Google sign-in, a stale anonymous sign-in and a failed second attempt each give their own true sentence, and the device data is cleared only when it should be. On a real account (the owner, deliberately): after Delete everything the docket is empty and no account record remains.

**What actually happened:**
