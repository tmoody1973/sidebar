# Sidebar mockups

Twelve screens, exported as source files from the design canvas. View them rendered at https://claude.ai/artifact/2YA98zqG3HsP7mLyemRUto

## How to read these files

Each `.dc.html` file is one screen. They will **not** render if opened directly in a browser: they depend on the canvas runtime (`support.js`) and use template tags.

- Layout and styling are plain HTML with inline `style` attributes inside `<x-dc>`.
- `{{name}}` is a value supplied by the `renderVals()` function in the `<script>` at the bottom of the file. Sample data lives there.
- `<sc-for list="{{items}}" as="item">` repeats its contents for each item.
- `<sc-if value="{{flag}}">` shows its contents when the flag is true.
- `canvas.json` lists every screen with its title and size.

Use them as a reference for layout, copy, states and colour roles. Do not copy the markup into the app; build with HeroUI v3 components. The mockups use a neutral style of their own, not HeroUI's.

All bills, legislators, organizations and numbers in the mockups are sample data.

## Screens

| File | Screen | Build tier |
| --- | --- | --- |
| `Main.dc.html` | Extension: story that cites a bill number | Must |
| `ExtIssue.dc.html` | Extension: policy ideas found in a story with no bill numbers | Should |
| `PanelRelated.dc.html` | Extension: related bills and the cloud consent prompt | Should |
| `States.dc.html` | Extension: loading, model downloading, no bills, lookup failed, offline, unsupported device | Must |
| `Docket.dc.html` | Web app: docket with the "changed" strip | Must |
| `BillPage.dc.html` | Web app: bill page with tabs (Overview, Second opinion, Lobbying, History) | Must for Overview; Should for the others |
| `Ledger.dc.html` | Web app: privacy ledger and reading trail | Must |
| `Settings.dc.html` | Web app: settings | Must for model status and AI mode; rest Later |
| `Onboarding.dc.html` | Web app: onboarding and model setup | Should |
| `Watches.dc.html` | Web app: topic watches | Should (one watch) |
| `Legislator.dc.html` | Web app: legislator record (a record, not a score) | Later |
| `Clients.dc.html` | Web app: client folders for the lobbyist persona | Later |

## Colour roles used in the mockups

| Role | Colour | Used for |
| --- | --- | --- |
| On-device | Green text `#0B6B50` on `#E3F4EE` | Anything that ran on the device or is stored only there |
| Cloud | Amber text `#7A3A05` on `#FDF0E1` | Anything sent to the cloud, and the consent prompt |
| Lookup / neutral | Grey text `#344054` on `#F0F2F5` | Public record lookups |
| Primary action | Blue `#1F4FD8` | The one main button per screen |
| Ink / secondary text | `#101828` / `#475467` | Body and supporting text |

Every badge also carries a word, so the colours never carry meaning alone.
