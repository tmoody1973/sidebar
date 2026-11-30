# 041: Readers can sign out of their Google account on the website, from the navigation and from Settings

**Decision:** A signed-in reader sees "Sign out" under "Signed in as ..." in the navigation and next to "Delete everything" in Settings. It signs out, starts a fresh anonymous session, reloads the docket (empty) and says so.

**Why this came up:** Until now the website showed only "Signed in as ..." with no way out. The owner asked for sign-out. What was at stake: bills saved with Google look gone after signing out, so the message has to say they are not.

**Options**
- **Sign out, start a new anonymous session, and say the bills are still in the Google account (chosen).** The reader sees an empty docket until they sign in again.
- **Sign out and show nothing new.** The reader would think their bills were deleted.

**What we chose and why:** The owner asked for it (2026-11-30); Claude drafted the wording and the order. It writes one "Sign out" row in the privacy ledger, like the sign-in rows. The extension has no sign-out because it has no Google sign-in.

**What we gave up:** Nothing permanent; the extension has no equivalent.

**How we'll know if this was right:** Signing out in the browser lands on an empty docket with the sentence, and signing in again brings the bills back.

**What actually happened:**
