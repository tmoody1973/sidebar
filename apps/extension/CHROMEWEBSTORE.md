# Chrome Web Store Listing — Sidebar

> Last Updated: 2026-11-28

## Store Listing

**Extension Name**
Sidebar

**Short Description**
Shows the bills behind a news story, with official status, while the article stays on your computer.

**Detailed Description**
Sidebar shows the legislation behind the news story you are reading, read privately on your own computer.

Open a story that mentions a bill and click Sidebar. A panel opens beside the page with each bill's official title, where it stands, its sponsor, its last action and a link to the official record. A short plain-language summary is written on your computer. Save any bill to your docket to follow it, and see which saved bills have moved since you last looked.

How to use it: open a news story, click the Sidebar icon in the toolbar, then click "Read this article". Save bills you want to follow. Open your docket from the panel.

Privacy: the article you are reading is never sent anywhere. Sidebar sends only a bill number to look up its official record, and only a bill's ID when you save it. A privacy ledger lists every request Sidebar makes and exactly what it sent.

Support: [to fill in: GitHub Issues URL once the repo is public]

**Category**
News & Weather

**Single Purpose**
Shows the official record of bills mentioned in the news story the user is reading.

**Primary Language**
English

## Graphics & Assets

| Asset | Dimensions | Status | Filename |
|-------|-----------|--------|----------|
| Store Icon | 128×128 PNG | ⬜ Not created | |
| Screenshot 1 | 1280×800 | ⬜ Not created | |
| Screenshot 2 | 1280×800 | ⬜ Not created | |
| Small Promo Tile | 440×280 | ⬜ Not created | |

### Screenshot Notes
1. A news story with the panel open showing one bill card and the On-device badge.
2. The privacy ledger showing "Article text sent: 0".

## Permissions Justification

| Permission | Type | Justification |
|------------|------|---------------|
| sidePanel | permissions | Sidebar's whole interface is a panel shown beside the story the user is reading. |
| scripting | permissions | When the user clicks "Read this article", Sidebar reads the text of the open page so it can find bill numbers in it. The text stays on the user's computer. |
| tabs | permissions | Sidebar needs to know which tab is showing the story so the "Read this article" button reads that page. A button inside the side panel cannot use temporary tab access, so this permission is required. |
| storage | permissions | Keeps the privacy ledger and settings on the user's computer. |
| `<all_urls>` | host_permissions | News stories can be on any site. Sidebar reads a page only when the user clicks "Read this article" on it. |

## Privacy & Data Use

### Data Collection

**Does the extension collect user data?** Yes, minimally.

| Data Type | Collected? | Transmitted Off-Device? | Purpose | Shared with Third Parties? |
|-----------|-----------|------------------------|---------|---------------------------|
| Personally identifiable info | No | No | | No |
| Health info | No | No | | No |
| Financial info | No | No | | No |
| Authentication info | Yes (an anonymous account ID; Google account if the user signs in on the website) | Yes, to Firebase Authentication | Keeps the user's saved bills | No |
| Personal communications | No | No | | No |
| Location | No | No | | No |
| Web history | No | No | | No |
| User activity | Yes (bill IDs the user saves) | Yes, to the user's own account | The docket | No |
| Website content | Read on the device only | No | Finding bill numbers in the story | No |

### Data Use Certification
- [x] Data is NOT sold to third parties
- [x] Data is NOT used for purposes unrelated to the extension's core functionality
- [x] Data is NOT used for creditworthiness or lending purposes

## Privacy Policy

**Privacy Policy URL**
[to fill in: https://sidebar-law.web.app/privacy once published]

## Distribution

**Visibility**: Unlisted for the hackathon; loaded unpacked by judges.
**Regions**: All regions

## Developer Info

**Publisher Name** [to fill in]
**Contact Email** [to fill in]
**Homepage URL** https://sidebar-law.web.app

## Version History

| Version | Date | Changes | Status |
|---------|------|---------|--------|
| 0.1.0 | 2026-11-28 | Scaffold: side panel opens from the toolbar icon | Draft |

## Review Notes

### Known Issues / Limitations
- Requires Google Chrome on desktop (the on-device model is not available in other Chromium browsers).
- The on-device model downloads once (about 4 GB) the first time it is needed.
