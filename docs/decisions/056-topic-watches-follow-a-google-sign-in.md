# 056: Topic watches are recreated when a reader signs in to an existing Google account

**Decision:** When signing in to a Google account that already exists moves the reader to that account, each topic watch from this browser is created again under the new account, with the same words, place and origin.

**Why this came up:** Decision 021 already copies the docket across. A watch left behind in the old, temporary account would be lost without a word.

**Options**
- **Recreate each watch under the new account (chosen).** Matches are listed again; dismissed matches are not carried. Cost: dismissals start over.
- **Say in the message that watches were not moved.** Cost: the reader loses them and has to retype.

**What we chose and why:** The first. Tarik approved the recommended option on 2026-11-30 (owner approval, all of plan 3a's decisions). If it fails, the docket message stays and one sentence is added: "Your topic watches could not be moved. Create them again on this account."

**What we gave up:** Dismissed matches can come back as new after the move. Also, plainly: watches created before signing in with Google stay in the old anonymous account, which the reader can no longer reach, and the nightly check keeps running them (wasted work, and the words stay stored) until a server cleanup exists. That cleanup (delete topic watches of anonymous accounts that have not been used for a long time) is **not built**.

**How we'll know if this was right:** After moving into a Google account, the same watches appear there, and a failed move says so.

**What actually happened:**
