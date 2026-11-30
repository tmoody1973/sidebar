# 026: Highlights use the browser's highlight layer, not changes to the page

**Decision:** Sidebar marks bill numbers and named lawmakers inside the article with the browser's built-in text-highlight feature (the CSS Custom Highlight API), which tints text without adding, wrapping or moving anything in the page. The key to the colours sits in the side panel, not on the page.

**Why this came up:** Decision 016 said Sidebar would highlight what it found in the article, and that it would add no controls and change nothing else. Two designs draw the marks as little coloured boxes with a bottom border and a little padding, and one draws a legend at the foot of the article. Drawing those exactly would mean editing the news site's own structure of elements (the DOM, the page's own tree of headings, paragraphs and links) or laying extra elements on top. News sites' scripts re-draw their pages, and an edited page can break links, layout or the site's own code. What was at stake: either the marks drift from the design, or Sidebar risks breaking a page the reader came to read.

**Options**
- **The browser's highlight layer (chosen).** Nothing in the page changes; the marks die with the page, so a reload clears them. Cost: the design's side padding and bottom border cannot be drawn (a 2 px underline stands in), marks cannot be hovered or focused, and screen readers are not told a phrase is marked.
- **Wrap each phrase in a mark element.** Matches the design to the pixel and screen readers announce "highlight". Cost: it edits the site's page. Sites that redraw themselves can drop or duplicate the marks, padding shifts lines, and undoing it means re-stitching split text.
- **Draw boxes in an overlay on top of the page.** Cost: it adds an element, must follow every scroll and resize, and can cover links.

**What we chose and why:** The first option, on Tarik's approval of the plan's recommended choices on 2026-11-30 (Claude recommended; Tarik approved). It is the only option that keeps decision 016's promise literally: the page is byte-for-byte unchanged before, during and after. The legend moved into the panel for the same reason (an element on the page is a change to the page). Policy ideas found in the cloud use amber, because green means "on your device" everywhere else in the design.

**What we gave up:** The design's exact look (padding, a border instead of an underline). A signal for screen-reader users on the page itself: the panel's legend and each card's "Found in this story" quote carry the same information instead. Secrecy that Sidebar ran: the browser's list of highlights is visible to the news site's own scripts, so a site can tell that Sidebar marked text on its page and can read which phrases were marked (the bill numbers and lawmakers Sidebar resolved). It cannot see the panel, the cards, the ledger or anything beyond its own page, and no article text leaves the computer. Marks inside iframes, shadow roots and reads from a text selection.

**How we'll know if this was right:** The check from decision 016: on the test articles, each highlighted phrase is one Sidebar used for a card, the page's layout and links still work, and a reload removes the highlights. Plus: the page's HTML is identical before and after on every test-set page (the extension end-to-end tests do this on the five saved pages and the mock). Still to check by the owner: the same on live pages in real Chrome with the on-device model.

**What actually happened:**
