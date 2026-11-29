import { describe, expect, it } from "vitest";
import { referralCommittee } from "../src/committee";
import { fromCongressGov, fromOpenStates, type BillAction } from "../src/record";
import { fixture } from "./load";

const NOW = new Date("2026-11-28T12:00:00Z");
const a = (text: string, date = "2025-01-03"): BillAction => ({ date, text, code: null, classification: [], chamber: null });
const hr1 = () =>
  fromCongressGov(fixture("congress-hr1.json"), fixture("congress-hr1-actions.json"), fixture("congress-hr1-summaries.json"), fixture("congress-hr1-cosponsors.json"), NOW);

describe("referralCommittee", () => {
  it("reads a federal House referral", () => expect(referralCommittee([a("Referred to the House Committee on Ways and Means.")])).toBe("House Committee on Ways and Means"));

  it("reads a Senate 'read twice and referred' action", () => expect(referralCommittee([a("Read twice and referred to the Committee on Finance.")])).toBe("Committee on Finance"));

  it("keeps only the first committee of a multiple referral", () =>
    expect(
      referralCommittee([a("Referred to the Committee on Energy and Commerce, and in addition to the Committee on Ways and Means, for a period to be subsequently determined")]),
    ).toBe("Committee on Energy and Commerce"));

  it.each([
    ["Read twice and referred to the Committee on Health, Education, Labor, and Pensions.", "Committee on Health, Education, Labor, and Pensions"],
    ["Read twice and referred to the Committee on Commerce, Science, and Transportation.", "Committee on Commerce, Science, and Transportation"],
    ["Referred to the House Committee on Agriculture, Nutrition, and Forestry", "House Committee on Agriculture, Nutrition, and Forestry"],
    ["Read first time and referred to Committee on Housing, Rural Issues and Forestry", "Committee on Housing, Rural Issues and Forestry"],
    ["Referred to committee on Finance by Committee on Ways and Means pursuant to s. 16.47", "committee on Finance"],
    ["Referred to the Committee on Energy and Commerce, for a period to be subsequently determined", "Committee on Energy and Commerce"],
  ])("keeps a committee name with commas whole: %s", (text, name) => expect(referralCommittee([a(text)])).toBe(name));

  it("ignores subcommittee referrals", () => expect(referralCommittee([a("Referred to the Subcommittee on Health.")])).toBeNull());

  it("ignores calendar referrals and motions to commit", () =>
    expect(
      referralCommittee([
        a("Referred to calendar of 7-2-2025 pursuant to Assembly Rule 93"),
        a("Motion by Senator King to commit to Senate Committee on Finance with instructions rejected in Senate by Voice Vote."),
      ]),
    ).toBeNull());

  it("picks the earliest referral by date", () =>
    expect(referralCommittee([a("Referred to the Committee on Rules.", "2025-03-01"), a("Referred to the Committee on the Judiciary.", "2025-01-10")])).toBe("Committee on the Judiciary"));

  it("reads Wisconsin wording (AB 300 fixture)", () =>
    expect(referralCommittee(fromOpenStates((fixture("openstates-wi-2025-ab300.json") as { results: unknown[] }).results[0], null, NOW).actions)).toBe("Committee on Criminal Justice and Public Safety"));

  it("reads a Wisconsin joint committee (AB 50 fixture)", () =>
    expect(referralCommittee(fromOpenStates((fixture("openstates-wi-2025-ab50.json") as { results: unknown[] }).results[0], null, NOW).actions)).toBe("Joint Committee on Finance"));

  it("returns null for H.R. 1, which was reported as an original measure", () => expect(referralCommittee(hr1().actions)).toBeNull());
});
