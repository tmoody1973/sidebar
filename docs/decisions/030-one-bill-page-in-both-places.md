# 030: The extension's bill page gets the same tabs as the website

**Decision:** The bill page in the extension and on the website is the same component, so the extension gets the new tabs too; its only difference is that Share copies the website address, because a `chrome-extension://` address opens nowhere else.

**Why this came up:** Decision 003 ("written once, packaged twice") says one `BillPage` serves both. We could have kept the extension's page as one long page.

**Options**
- **Same page, same tabs (chosen).** Cost: none beyond one extra setting (the share address).
- **The extension keeps one long page.** Cost: a second layout to build and test, and the main copy would match the design less.

**What we chose and why:** Tarik approved the recommended option on 2026-11-30.

**What we gave up:** A shorter page inside the narrow extension window; tabs there need one more click.

**How we'll know if this was right:** After the extension is rebuilt and reloaded, its bill page shows the same four tabs and Share copies a `https://sidebar-law.web.app/bill/...` address.

**What actually happened:**
