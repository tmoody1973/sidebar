# 016: Sidebar highlights what it found inside the article

**Decision:** After the reader clicks Read, Sidebar marks the bill numbers, named legislators and policy ideas it found in the news article itself, as the designs show.

**Why this came up:** Two designs show highlights and underlines inside the article, with a legend ("Green underline: a policy idea Sidebar found on your device"). The project's rules said nothing is injected into news pages in this version, so the build kept everything in the side panel. What was at stake: the designs were only half built, but changing someone else's web page is the kind of thing that breaks on some sites.

**Options**
- **Keep everything in the panel.** Nothing on the news page changes. Cost: the reader has to match the panel's cards to the article by eye, and two designed screens stay incomplete.
- **Highlight inside the article (chosen).** The reader sees at a glance where each bill or idea came from. Cost: Sidebar now changes how the page looks, and some sites' layouts or scripts may fight the highlights.

**What we chose and why:** Tarik chose to build the highlights. Nothing about privacy changes: the marking happens on the reader's own screen, only after they click Read, and nothing is sent anywhere. Sidebar adds no buttons or other controls to the page.

**What we gave up:** The simple guarantee that Sidebar never touches the news page. Highlights will need testing on many sites, and some pages will show them imperfectly.

**How we'll know if this was right:** On the test articles, each highlighted phrase is one Sidebar actually used for a card, the page's own layout and links still work, and the highlights disappear when the page is reloaded.

**What actually happened:**
