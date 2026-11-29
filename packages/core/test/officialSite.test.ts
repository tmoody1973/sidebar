import { describe, expect, it } from "vitest";
import { officialSite } from "../src/officialSite";

const CG = "https://www.congress.gov/bill";
describe("officialSite", () => {
  it.each([
    ["us-119-hr-5408", `${CG}/119th-congress/house-bill/5408`],
    ["us-119-s-1837", `${CG}/119th-congress/senate-bill/1837`],
    ["us-118-hjres-7", `${CG}/118th-congress/house-joint-resolution/7`],
    ["us-119-sconres-3", `${CG}/119th-congress/senate-concurrent-resolution/3`],
    ["us-119-hres-12", `${CG}/119th-congress/house-resolution/12`],
  ])("%s", (id, url) => {
    expect(officialSite(id)).toEqual({ source: "Congress.gov", siteName: "Congress.gov", url });
  });
  it.each([
    ["wi-2025-ab-180", "https://docs.legis.wisconsin.gov/2025/proposals/ab180"],
    ["wi-2025-sjr-4", "https://docs.legis.wisconsin.gov/2025/proposals/sjr4"],
  ])("%s", (id, url) => {
    expect(officialSite(id)).toEqual({ source: "Open States", siteName: "the Wisconsin Legislature site", url });
  });
  it("invalid id", () => expect(officialSite("nonsense")).toBeNull());
});
