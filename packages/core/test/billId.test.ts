import { describe, expect, it } from "vitest";
import { BILL_ID_PATTERN, displayNumber, formatBillId, parseBillId } from "../src/billId";

describe("formatBillId", () => {
  it("formats a federal bill", () => {
    expect(formatBillId({ jurisdiction: "us", congressOrSession: 118, type: "hr", number: 2 })).toBe("us-118-hr-2");
  });
  it("formats a Wisconsin bill", () => {
    expect(formatBillId({ jurisdiction: "wi", congressOrSession: 2025, type: "ab", number: 50 })).toBe("wi-2025-ab-50");
  });
});

describe("parseBillId", () => {
  it("round-trips a Wisconsin ID", () => {
    const parts = parseBillId("wi-2025-ab-50");
    expect(parts).toEqual({ jurisdiction: "wi", congressOrSession: 2025, type: "ab", number: 50 });
    expect(formatBillId(parts!)).toBe("wi-2025-ab-50");
  });
  it.each(["us-118-hr-2; drop", "US-118-HR-2", "ca-2025-ab-5", "us-118-ab-2", "wi-2025-hr-2", "us-118-hr-0", "us-118-hr-02", ""])(
    "rejects %j",
    (id) => {
      expect(parseBillId(id)).toBeNull();
      expect(BILL_ID_PATTERN.test(id)).toBe(false);
    },
  );
});

describe("displayNumber", () => {
  it.each([
    [{ jurisdiction: "us", type: "hr", number: 2 }, "H.R. 2"],
    [{ jurisdiction: "us", type: "s", number: 456 }, "S. 456"],
    [{ jurisdiction: "us", type: "hres", number: 7 }, "H.Res. 7"],
    [{ jurisdiction: "us", type: "sjres", number: 3 }, "S.J.Res. 3"],
    [{ jurisdiction: "us", type: "hconres", number: 14 }, "H.Con.Res. 14"],
    [{ jurisdiction: "wi", type: "ab", number: 50 }, "AB 50"],
    [{ jurisdiction: "wi", type: "sb", number: 12 }, "SB 12"],
    [{ jurisdiction: "wi", type: "ajr", number: 4 }, "AJR 4"],
  ] as const)("%j -> %s", (parts, expected) => {
    expect(displayNumber(parts)).toBe(expected);
  });
});
