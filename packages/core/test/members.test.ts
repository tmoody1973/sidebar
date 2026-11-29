import { describe, expect, it } from "vitest";
import { matchMember, type Member } from "../src/members";
import { billIdFromGovinfo } from "../src/govinfo";

const M: Member[] = [
  { id: "F000454", first: "Bill", last: "Foster", nickname: null, full: "Bill Foster", chamber: "House", state: "IL" },
  { id: "S000168", first: "María", last: "Salazar", nickname: null, full: "María Elvira Salazar", chamber: "House", state: "FL" },
  { id: "D000563", first: "Richard", last: "Durbin", nickname: "Dick", full: "Richard J. Durbin", chamber: "Senate", state: "IL" },
  { id: "J000001", first: "Mike", last: "Johnson", nickname: null, full: "Mike Johnson", chamber: "House", state: "LA" },
  { id: "J000002", first: "Mike", last: "Johnson", nickname: null, full: "Mike Johnson", chamber: "House", state: "SD" },
];

describe("matchMember", () => {
  it("matches a full name with a title in front", () => {
    expect(matchMember(M, { name: "Rep. Bill Foster" })).toBe("F000454");
  });
  it("ignores accents and matches the official full name", () => {
    expect(matchMember(M, { name: "Maria Elvira Salazar" })).toBe("S000168");
  });
  it("matches a nickname with the last name", () => {
    expect(matchMember(M, { name: "Sen. Dick Durbin" })).toBe("D000563");
  });
  it("never matches a last name alone", () => {
    expect(matchMember(M, { name: "Foster" })).toBeNull();
  });
  it("returns nothing when two members share the name and the state does not settle it", () => {
    expect(matchMember(M, { name: "Mike Johnson" })).toBeNull();
    expect(matchMember(M, { name: "Mike Johnson", state: "LA" })).toBe("J000001");
  });
  it("uses the chamber to rule a member out", () => {
    expect(matchMember(M, { name: "Bill Foster", chamber: "Senate" })).toBeNull();
  });
});

describe("billIdFromGovinfo", () => {
  it("turns GovInfo package IDs into bill IDs, dropping the version", () => {
    expect(billIdFromGovinfo("BILLS-119s5358is")).toBe("us-119-s-5358");
    expect(billIdFromGovinfo("BILLS-119hr10227ih")).toBe("us-119-hr-10227");
    expect(billIdFromGovinfo("BILLS-119sjres12rs")).toBe("us-119-sjres-12");
    expect(billIdFromGovinfo("BILLS-119hconres5eh")).toBe("us-119-hconres-5");
  });
  it("rejects anything else", () => {
    expect(billIdFromGovinfo("CRPT-119hrpt12")).toBeNull();
  });
});

describe("the generated member list", () => {
  it("finds Rep. Bill Foster (E1) and covers both chambers", async () => {
    const { MEMBERS_US } = await import("../src/members-us");
    expect(matchMember(MEMBERS_US, { name: "Rep. Bill Foster", state: "IL" })).toBe("F000454");
    expect(MEMBERS_US.filter((m) => m.chamber === "Senate")).toHaveLength(100);
  });
});
