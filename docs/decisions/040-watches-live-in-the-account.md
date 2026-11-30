# 040: A topic watch is saved in the reader's account and checked every night on the server

**Decision:** Creating a topic watch saves the reader's own words in their Sidebar account, and a nightly job (a scheduled function: a program Google runs at a set time) checks them against the official records.

**Why this came up:** A watch is the reader's own words about an issue they care about. Sidebar's rule is that personal context stays on the device unless the reader chooses to send it. A watch that says "Checked every night" needs something to run at night, and a closed browser cannot.

**Options**
- **Save it in the account, check it on the server (chosen).** Creating a watch is the choice to send the words; the page says so next to the box and the privacy ledger records it. Cost: the reader's topic words sit on Google's servers, tied to the account, until the reader deletes the watch.
- **Keep it on the device and check when the page opens.** Cost: "Checked every night" would be false, the website and the extension would show different watches, and the panel's "Watch this topic" could never reach the website.
- **Save it in the account but check only when the reader opens the page.** Cost: the words are stored anyway, and there is nothing "new since last night".

**What we chose and why:** The first. Tarik approved the recommended option on 2026-11-30 (owner approval, all of plan 3a's decisions). It is the only option where the promise on the page is true.

**What we gave up:** A new kind of stored personal data (README privacy section now lists it), and the simple claim that nothing about the reader's interests leaves the device.

**How we'll know if this was right:** A watch created in the panel appears on the website with its matches, and the Delete button removes the words and the listed bills from the account.

**What actually happened:**
