# 038: The extension opens the setup page once when it is installed, and the website has the same page at /setup

**Decision:** On a first install the extension opens its onboarding page in a tab, once. The website serves /setup, which the landing page's install button now links to.

**Why this came up:** Chrome starts the on-device model download only after a click, so a setup page is the natural place to offer it. A reader who comes from the website should find the same steps. What was at stake: a page that opens on every update would be a nuisance.

**Options**
- **Open on first install only, and serve /setup on the website (chosen).** The landing page's install button no longer scrolls to the try-it section.
- **Extension only.** A reader on the website has no model setup.

**What we chose and why:** Tarik chose the first option (owner approval, 2026-11-30). Only the "install" reason opens it, not updates.

**What we gave up:** The landing page's old "#try" anchor for the install button.

**How we'll know if this was right:** A fresh headless install opens exactly one onboarding tab, and the website's landing button goes to /setup.

**What actually happened:**
