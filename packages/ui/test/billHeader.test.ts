import { describe, expect, it } from "vitest";
import { sponsorLine } from "../src/bill/header";
import { ab50, action, hr1234 } from "./billFixtures";

describe("sponsorLine", () => {
  it("name, cosponsors and the committee of referral", () => {
    expect(sponsorLine(hr1234())).toBe("Sponsor: Rep. Dana Whitfield · 42 cosponsors · House Committee on Energy and Commerce");
  });

  it("keeps party and state as plain text, as the page did before", () => {
    const r = hr1234({ sponsor: { name: "Rep. Dana Whitfield", party: "Democrat", state: "CA", district: "12", url: null }, cosponsorCount: 1 });
    expect(sponsorLine(r)).toBe("Sponsor: Rep. Dana Whitfield, Democrat, CA-12 · 1 cosponsor · House Committee on Energy and Commerce");
  });

  it("Wisconsin counts other authors", () => {
    expect(sponsorLine(ab50())).toBe("Sponsor: Rep. Pat Example, Democratic, WI-12 · 3 other authors · committee on Housing and Real Estate");
  });

  it("leaves the committee out when no referral is listed", () => {
    expect(sponsorLine(hr1234({ actions: [action("2026-03-04", "Introduced in House")] }))).toBe("Sponsor: Rep. Dana Whitfield · 42 cosponsors");
  });

  it("says so when no sponsor is listed", () => {
    expect(sponsorLine(hr1234({ sponsor: null, cosponsorCount: null, actions: [] }))).toBe("Sponsor: Not listed in the official record");
  });
});
