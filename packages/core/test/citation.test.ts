import { describe, expect, it } from "vitest";
import { citation } from "../src/citation";
import type { BillRecord } from "../src/record";

// Formats checked 2026-11-30 against:
//  APA 7 (defers to Bluebook), unenacted federal bill "Title, H.R. or S. number, ### Cong. (Year). URL":
//    https://owl.purdue.edu/owl/research_and_citation/apa_style/apa_formatting_and_style_guide/apa_legal%20references%20.html
//    APA 7 gives no pattern for an unenacted state bill (https://guides.libs.uga.edu/c.php?g=609714&p=9621546),
//    so the state form is the same pattern with the legislature in place of "Cong.".
//  MLA 9 (MLA Style Center, "Documenting Legal Works in MLA Style"), Federal Bills and State Senate Bills:
//    https://style.mla.org/documenting-legal-works/
//  Chicago 17, section 14.295 bills and resolutions; the CMOS text is behind a login, so the note form
//    "Title, H.R. 1599, 114th Cong. (2015)." is taken from university guides that quote it:
//    https://libguides.cedarville.edu/c.php?g=881826&p=6335670 and https://libguides.nps.edu/citation/chicagonb
//    No state-bill pattern is stated; the same note form is used with the legislature in place of "Cong.".

const base: BillRecord = {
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
  actions: [{ date: "2026-03-04", text: "Introduced in House", code: null, classification: [], chamber: null }],
  latestAction: null,
  lawNumber: null,
  summaryText: "SECRET-SUMMARY-WORDS",
  officialUrl: "https://www.congress.gov/bill/119th-congress/house-bill/1234",
  sessionEnded: false,
  source: "congress.gov",
  fetchedAt: 0,
};
const wi: BillRecord = {
  ...base,
  billId: "wi-2025-ab-50",
  jurisdiction: "wi",
  congressOrSession: 2025,
  displayNumber: "AB 50",
  title: "Notice period for rent increases",
  originChamber: "Assembly",
  actions: [{ date: "2025-02-18", text: "Introduced", code: null, classification: ["introduction"], chamber: "Assembly" }],
  officialUrl: "https://docs.legis.wisconsin.gov/2025/proposals/ab50",
  source: "openstates",
};

describe("citation: federal bill", () => {
  it("APA", () => expect(citation(base, "apa")).toBe("Insulin Price Cap Act, H.R. 1234, 119th Cong. (2026). https://www.congress.gov/bill/119th-congress/house-bill/1234"));
  it("MLA", () =>
    expect(citation(base, "mla")).toBe("United States, Congress, House. Insulin Price Cap Act. Congress.gov, www.congress.gov/bill/119th-congress/house-bill/1234. 119th Congress, House Bill 1234, introduced 4 Mar. 2026."));
  it("Chicago", () => expect(citation(base, "chicago")).toBe("Insulin Price Cap Act, H.R. 1234, 119th Cong. (2026), https://www.congress.gov/bill/119th-congress/house-bill/1234."));
  it("uses the short title when there is one", () => expect(citation({ ...base, shortTitle: "Insulin Cap Act" }, "apa")).toMatch(/^Insulin Cap Act, H\.R\. 1234/));
  it("a Senate bill names the Senate in MLA", () =>
    expect(citation({ ...base, displayNumber: "S. 456", originChamber: "Senate" }, "mla")).toContain("United States, Congress, Senate. Insulin Price Cap Act."));
  it("leaves the year out when no dated action exists, never guessing", () => {
    expect(citation({ ...base, actions: [] }, "apa")).toBe("Insulin Price Cap Act, H.R. 1234, 119th Cong. https://www.congress.gov/bill/119th-congress/house-bill/1234");
    expect(citation({ ...base, actions: [] }, "mla")).toBe("United States, Congress, House. Insulin Price Cap Act. Congress.gov, www.congress.gov/bill/119th-congress/house-bill/1234. 119th Congress, House Bill 1234.");
  });
});

describe("citation: Wisconsin bill", () => {
  it("APA", () => expect(citation(wi, "apa")).toBe("Notice period for rent increases, AB 50, 2025–2026 Wis. Leg. (2025). https://docs.legis.wisconsin.gov/2025/proposals/ab50"));
  it("MLA", () =>
    expect(citation(wi, "mla")).toBe("Wisconsin State, Legislature. Assembly Bill 50. Wisconsin State Legislature, 18 Feb. 2025, docs.legis.wisconsin.gov/2025/proposals/ab50."));
  it("Chicago", () => expect(citation(wi, "chicago")).toBe("Notice period for rent increases, AB 50, 2025–2026 Wis. Leg. (2025), https://docs.legis.wisconsin.gov/2025/proposals/ab50."));
});

describe("citation: only record facts", () => {
  it("never carries summary text or sponsor names", () => {
    for (const style of ["apa", "mla", "chicago"] as const) {
      const text = citation(base, style);
      expect(text).not.toContain("SECRET-SUMMARY-WORDS");
      expect(text).not.toContain("Whitfield");
    }
  });
});
