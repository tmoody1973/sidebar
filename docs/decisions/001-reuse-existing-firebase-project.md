# 001: Reuse an empty Google Cloud project as Sidebar's Firebase project

**Decision:** Sidebar runs in the existing, empty project `gen-lang-client-0217307669`, renamed "Sidebar", with the public address `sidebar-law.web.app` added on top.

**Why this came up:** Creating a fresh project named `sidebar-law` failed. Google refused because the personal Google account already holds 26 cloud projects, its limit. Without a project there is no way to test anything, and the first hour of a 52-hour build was at stake.

**Options**
- **Reuse an empty shell project.** Instant, no clicks. Cost: the internal ID is a meaningless string that shows up in config files forever.
- **Use a different Google account.** A clean ID. Cost: a few minutes of sign-in, and the work account sits under an organization whose rules were unknown.
- **Delete an old project, then create.** Cost: deletion is permanent after 30 days, and a deleted project may keep counting against the limit for those 30 days, so it might not free a slot today.

**What we chose and why:** Reuse, chosen by Tarik from options Claude laid out. The shell had billing off, no keys and nothing running, so nothing could break. A Hosting "site" gives the readable public address anyway.

**What we gave up:** A clean project ID. Also, adding Firebase to a project cannot be undone short of deleting the whole project.

**How we'll know if this was right:** No setup step during the weekend is blocked or confused by the project's origin, and judges only ever see `sidebar-law.web.app`.

**What actually happened:**
