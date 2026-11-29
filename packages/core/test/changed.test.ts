import { describe, expect, it } from "vitest";
import { changedSince } from "../src/changed";
import type { BillRecord } from "../src/record";

const current = (latestAction: BillRecord["latestAction"]) => ({ latestAction }) as BillRecord;

describe("changedSince", () => {
  it("is unchanged when date and text match", () => {
    expect(changedSince({ lastSeenActionDate: "2025-07-04", lastSeenActionText: "Became law" }, current({ date: "2025-07-04", text: "Became law" }))).toEqual({ changed: false, from: "Became law", to: "Became law" });
  });
  it("is changed when the date differs", () => {
    expect(changedSince({ lastSeenActionDate: "2025-07-01", lastSeenActionText: "Passed Senate" }, current({ date: "2025-07-04", text: "Became law" }))).toEqual({ changed: true, from: "Passed Senate", to: "Became law" });
  });
  it("is changed when only the text differs", () => {
    expect(changedSince({ lastSeenActionDate: "2025-07-04", lastSeenActionText: "A" }, current({ date: "2025-07-04", text: "B" })).changed).toBe(true);
  });
  it("is unchanged when the record has no latest action", () => {
    expect(changedSince({ lastSeenActionDate: "2025-07-04", lastSeenActionText: "A" }, current(null)).changed).toBe(false);
  });
  it("is changed when a first action appears", () => {
    expect(changedSince({ lastSeenActionDate: null, lastSeenActionText: null }, current({ date: "2025-01-03", text: "Introduced" })).changed).toBe(true);
  });
});
