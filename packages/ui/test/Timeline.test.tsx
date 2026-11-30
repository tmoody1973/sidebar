// @vitest-environment jsdom
import { cleanup, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { stageDates, stageFromRecord } from "@sidebar/core";
import { Timeline, stageDateText } from "../src/bill/Timeline";
import { ab50, action, hr1234 } from "./billFixtures";

afterEach(cleanup);

const dateLines = () => within(screen.getByRole("region", { name: "Where it stands" })).getAllByRole("listitem").map((li) => li.querySelector("[data-stage-date]")?.textContent ?? null);

describe("Timeline dates", () => {
  it("fake H.R. 1234: reached stages carry a date, the next says Not yet, later ones nothing", () => {
    const r = hr1234();
    render(<Timeline record={r} stage={stageFromRecord(r)} />);
    expect(dateLines()).toEqual(["Mar 4, 2026", "Nov 19, 2026", "Not yet", "", ""]);
  });

  it("an ended bill (AB 50 failed) shows its outcome with a date and never Not yet", () => {
    const r = ab50();
    render(<Timeline record={r} stage={stageFromRecord(r)} />);
    expect(screen.getByText("Did not pass, Mar 23, 2026")).toBeTruthy();
    expect(dateLines()).not.toContain("Not yet");
  });

  it("a session that ended shows no Not yet", () => {
    const r = hr1234({ sessionEnded: true });
    render(<Timeline record={r} stage={stageFromRecord(r)} />);
    expect(dateLines()).not.toContain("Not yet");
    expect(screen.getByText("Session ended")).toBeTruthy();
  });

  it("a record with no actions: Introduced says the date is not in the record, Committee says Not yet", () => {
    const r = hr1234({ actions: [], latestAction: null });
    render(<Timeline record={r} stage={stageFromRecord(r)} />);
    expect(dateLines().slice(0, 2)).toEqual(["Date not in the record", "Not yet"]);
    expect(screen.getByText(/Not listed in the official record/)).toBeTruthy();
  });

  it("keeps the done and not-yet screen-reader text", () => {
    const r = hr1234();
    render(<Timeline record={r} stage={stageFromRecord(r)} />);
    expect(screen.getAllByText("(done)", { exact: false }).length).toBe(2);
    expect(screen.getAllByText("(not yet)", { exact: false }).length).toBe(3);
  });
});

describe("stageDateText", () => {
  const dates = (reachedOn: (string | null)[], outcomeOn: string | null = null) => ({ reachedOn: reachedOn as never, outcomeOn });

  it("reached without its own action: no borrowed date", () => {
    expect(stageDateText(1, { reached: 2, outcome: null }, dates(["2026-01-01", null, "2026-02-01", null, null]), false)).toBe("Date not in the record");
  });

  it("a law number with no law action", () => {
    const r = hr1234({ lawNumber: "119-5", actions: [action("2026-01-01", "Introduced in House")] });
    expect(stageDateText(4, stageFromRecord(r), stageDates(r), false)).toBe("Date not in the record");
  });
});
