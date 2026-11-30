# 033: Each copy of Sidebar keeps its own settings, and each Settings page says which copy it changes

**Decision:** Settings are saved separately by the website and by the Chrome extension, with the same names and the same code in both. The website's Settings page says it changes the website's copy.

**Why this came up:** Settings live in the place the browser gives each site: the website's own storage on one side, the extension's storage on the other. A web page cannot read an extension's storage. A reader who sets "On-device only" in one would reasonably expect the other to follow. What was at stake: a setting that looks shared but is not would make a privacy choice ("no cloud") silently not apply somewhere.

**Options**
- **One schema, two copies, each page says which copy it edits (chosen).** A reader who sets "On-device only" in the extension must set it again on the website.
- **A bridge, so the website can read the extension's storage.** Personal context would become readable by any script that ever runs on the website. A large security cost for a convenience.
- **Sync through the account database.** Impossible for personal context (it must never leave the device), needs a database-rules change and a deploy, and after a Google sign-in the website and the extension can be different accounts, so it would not even join them.

**What we chose and why:** Tarik chose the first option (owner approval, 2026-11-30). Claude drafted it. Privacy settings that cannot leak are worth more than settings that follow you.

**What we gave up:** One-step convenience across the two copies. A reader has to make the same choice twice, and the website's Settings page carries one extra sentence to say so.

**How we'll know if this was right:** Open Settings on the website and in the extension: each shows its own saved choices, and the website page says which copy it changes. Change AI mode in one and confirm the other does not move.

**What actually happened:**
