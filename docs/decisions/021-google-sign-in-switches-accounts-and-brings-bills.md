# 021: Signing in with Google switches to your existing account and brings your saved bills along

**Decision:** When a reader signs in with Google on the website and that Google account already has a Sidebar docket, the site signs them in to it and copies any bills saved in the current browser session into it.

**Why this came up:** On 2026-11-29 Google sign-in stopped working on the live website. The cause was in the original design, not in anything changed that day. The site gives every new browser session a temporary account, and the Google button did not sign anyone in: it attached the Google account to that temporary account. An account can only be attached once. So sign-in worked the first time and failed in every later session (a different browser, cleared site data, or arriving from the extension), with a message that left the reader where they were. What was at stake in the fix: a reader may have saved bills in the temporary session before signing in, and a careless switch would make them vanish.

**Options**
- **Switch accounts and leave the temporary session's bills behind.** Simplest. Cost: a reader who saved bills before signing in can no longer see them, and nothing tells them why.
- **Ask every time ("Bring my 3 saved bills?").** The reader decides. Cost: one more prompt in a sign-in flow, and more to build and test.
- **Switch accounts and copy the bills across (chosen).** Nothing is lost. Cost: bills saved "just to try" end up in the Google docket, and more code than a plain switch.

**What we chose and why:** Tarik chose to copy. Only bill IDs and the two public "last seen" fields are copied. A bill already in the Google docket is skipped, and the database's own rules refuse to overwrite an existing saved bill, so a copy can never damage what is there. If the Google docket cannot be read at that moment, the site still tries to copy everything, for the same reason. Every outcome has its own plain sentence, including the partial ones. Claude added one fix found in review: the docket reloads twice during the switch, and an older, slower reload could land last and hide the bills just copied, so the page now ignores any reload that has been overtaken.

**What we gave up:** The temporary account and its saved bills are left behind in the database, unreachable and not deleted. The copy is one-way and happens once, at sign-in. It does not join the website's account with the extension's: after signing in with Google on the site, bills saved in the extension still go to the extension's own account. That is a separate account-design question.

**How we'll know if this was right:** In a session that is not the one where Google was first attached, clicking "Sign in with Google" lands in the Google account's docket and says what came along. Confirmed by Tarik on the live site on 2026-11-29, a few minutes after the fix was deployed. Still to watch: a reader who saves a bill while signed out and then signs in should find it in the Google docket.

**What actually happened:**
