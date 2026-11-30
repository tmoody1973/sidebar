# In-article highlights: QA record (2026-11-30)

## What ran

`pnpm test:e2e:extension`: the built extension (`apps/extension/dist`) loaded in Playwright's own headless Chromium
(persistent context, `channel: "chromium"`), 14 tests, against mock pages and saved article pages served by route
interception (no network). The same three calls the panel makes (`insertCSS`, `executeScript` files, `executeScript`
func) were run from the extension's service worker into the exact document, as the plan's Task 4 says.

Isolated-world gate (Task 1 Step 6, run first): highlights registered from the extension's isolated world DO paint, the
page's DOM is unchanged, and `text-underline-offset` and `text-decoration-skip-ink` take effect (a 2 px blue underline
sits below the text). Both declarations stay.

## Findings

| Question | Answer |
| --- | --- |
| Do marks set from the ISOLATED world paint? | Yes (screenshots below). |
| Is `document.documentElement.outerHTML` identical before paint, after paint, after clear? | Yes, on the Main mock and all five saved test-set pages. |
| Can the page's own scripts see anything? | `CSS.highlights.has("sidebar-bill")` is `true` in the page's main world (the registry is shared between worlds), so a news site's script can tell Sidebar ran and which of its words are marked. `globalThis.sidebarHighlight` is `undefined` there (Sidebar's script stays isolated). README says so. |
| Does a reload clear the marks? | Yes. |
| Does closing the panel clear them? | Yes, within 2 s, through the `sidebar-panel` port. Proved red by renaming the port in `dist/service-worker.js`, then green again after a rebuild. |
| 300,000-character page | Painted well under 250 ms (asserted). |
| Dark site (light text on `#0b0f19`) | Marked text computes to `rgb(16, 24, 40)` on `rgb(227, 236, 255)`. |
| Forced colours | Marks use `Mark`/`MarkText`. |
| `chrome://version` | `executeScript` rejects; the message is in `0e-chrome-version-rejection.txt`. Paint is never attempted. |

## Screenshots (`docs/qa/2026-11-30/`)

- `0e-main.png` (Main mock painted) against `0e-design-main.png` (the mockup's own spans).
- `0e-extissue.png` (three green ideas) against `0e-design-extissue.png`; `0e-extissue-cloud.png` (amber kind).
- `0e-dark.png`, `0e-forced-colors.png`.

## Remaining differences from the designs

1. No 2 px side padding: `::highlight()` cannot draw padding. Lines therefore do not reflow around a mark, where the
   design's padded spans push text a few pixels (compare the first paragraph's wrap in the two Main screenshots).
2. The design's `border-bottom: 2px` is a 2 px `text-decoration` underline, 3 px below the baseline. It also draws
   through descenders (`skip-ink: none`) and sits under a link's own underline when the mark is over a link.
3. The legend is in the panel, not at the foot of the article (decision D4).
4. Cloud-found ideas are amber, not green (D6); the design shows only green.

## NOT run

- The live check on test set A1, A4, B1, B2, B4, B5 in real Chrome with the on-device model (Task 4 Step 5): not done.
  This build was headless-only, with no model and no owner Chrome. The owner should do it before relying on the
  marks on live pages.
- A screenshot of the panel with its legend: the legend is unit-tested (text, colours, 4.5:1 contrast, `aria-hidden`
  swatch, position above the footer in `App.highlights.test.tsx`) but not photographed.
- Fixtures A1 (The Hill) and B2 (Wisconsin Examiner) are hand-made stand-ins: those sites refused the download (HTTP
  403). A4, B4 and B5 are trimmed from real downloads (text replaced by same-length filler except the bill mentions).
