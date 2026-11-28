# 003: Ship the docket, bill page and ledger both inside the extension and on the website

**Decision:** The web screens (docket, bill page, privacy ledger) are written once and packaged twice: as full pages inside the Chrome extension, and on the website `sidebar-law.web.app`. The copy inside the extension is the main one.

**Why this came up:** Chrome and Firebase keep each site's sign-in and saved data separate, so the extension and the website behave like two buildings with no corridor. The plan needed things to cross: a bill saved in the panel shown in the web app, and ledger rows written in the extension shown on a ledger page.

**Options**
- **One website plus the extension, joined by a one-hour sign-in pass.** One home for the docket and a simple demo. Cost: on the website, the on-device model depends on the browser, so a user who forbids the cloud could see no summary on the bill page.
- **One app packaged twice (chosen).** The extension's copy shares the panel's sign-in, stored data and working on-device model. Cost: a second packaging step, and a website copy that can do less.
- **Google sign-in on both sides.** No pass needed. Cost: the hardest piece of extension work, and an empty website until the user signs in twice.

**What we chose and why:** Packaged twice, chosen by Tarik. Claude first recommended the website-plus-pass option for demo simplicity, then changed the recommendation after reading the persona document: the journalist, the congressional staffer and the lobbyist all list "on-device only mode" as a must, and only the extension copy can guarantee it on the bill page.

**What we gave up:** A single place for the docket, and some simplicity in the demo video, which must say which copy is on screen.

**How we'll know if this was right:** With on-device only mode on, the bill page inside the extension always shows an On-device summary for a bill whose summary fits, and the ledger shows zero cloud calls.

**What actually happened:**
