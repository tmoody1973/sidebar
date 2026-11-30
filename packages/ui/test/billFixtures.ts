import { fireEvent } from "@testing-library/react";
import type { BillAction, BillRecord } from "@sidebar/core";

export const action = (date: string, text: string, over: Partial<BillAction> = {}): BillAction => ({ date, text, code: null, classification: [], chamber: null, ...over });

// The fake H.R. 1234 the e2e fixtures use (apps/web/e2e/fakeServices.ts).
export const hr1234 = (over: Partial<BillRecord> = {}): BillRecord => ({
  billId: "us-119-hr-1234",
  jurisdiction: "us",
  congressOrSession: 119,
  displayNumber: "H.R. 1234",
  title: "Insulin Price Cap Act",
  shortTitle: null,
  otherTitles: [],
  sponsor: { name: "Rep. Dana Whitfield", party: null, state: null, district: null, url: null },
  cosponsorCount: 42,
  originChamber: "House",
  actions: [
    action("2026-03-04", "Introduced in House"),
    action("2026-03-06", "Referred to the House Committee on Energy and Commerce."),
    action("2026-09-30", "Subcommittee Hearings Held."),
    action("2026-11-19", "Reported by the Committee on Energy and Commerce"),
  ],
  latestAction: { date: "2026-11-19", text: "Reported by the Committee on Energy and Commerce" },
  lawNumber: null,
  summaryText: "Official summary text.",
  officialUrl: "https://www.congress.gov/bill/119th-congress/house-bill/1234",
  sessionEnded: false,
  source: "congress.gov",
  fetchedAt: 0,
  ...over,
});

export const ab50 = (over: Partial<BillRecord> = {}): BillRecord =>
  hr1234({
    billId: "wi-2025-ab-50",
    jurisdiction: "wi",
    congressOrSession: 2025,
    displayNumber: "AB 50",
    title: "Notice period for rent increases",
    originChamber: "Assembly",
    source: "openstates",
    officialUrl: "https://docs.legis.wisconsin.gov/2025/proposals/ab50",
    cosponsorCount: 3,
    sponsor: { name: "Rep. Pat Example", party: "Democratic", state: "WI", district: "12", url: null },
    actions: [
      action("2025-02-18", "Introduced", { classification: ["introduction"], chamber: "Assembly" }),
      action("2025-02-19", "Referred to committee on Housing and Real Estate", { classification: ["referral-committee"], chamber: "Assembly" }),
      action("2026-03-23", "Failed to pass pursuant to Senate Joint Resolution 1", { classification: ["failure"], chamber: "Assembly" }),
    ],
    latestAction: { date: "2026-03-23", text: "Failed to pass pursuant to Senate Joint Resolution 1" },
    ...over,
  });

// React Aria listens for the full pointer sequence, not a bare click.
export function press(el: Element): void {
  fireEvent.pointerDown(el, { button: 0, pointerType: "mouse", pointerId: 1 });
  fireEvent.mouseDown(el, { button: 0 });
  fireEvent.pointerUp(el, { button: 0, pointerType: "mouse", pointerId: 1 });
  fireEvent.mouseUp(el, { button: 0 });
  fireEvent.click(el, { button: 0 });
}

// jsdom has no ResizeObserver, which React Aria's Tabs uses to place its selection indicator.
export function stubResizeObserver(): void {
  globalThis.ResizeObserver ??= class {
    observe(): void {}
    unobserve(): void {}
    disconnect(): void {}
  };
}
