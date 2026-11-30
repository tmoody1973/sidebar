// @vitest-environment jsdom
import { cleanup, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { fromCongressGov } from "@sidebar/core";
import { HistoryTab } from "../src/bill/HistoryTab";
import { action, hr1234 } from "./billFixtures";
import { readFileSync } from "node:fs";
import { join } from "node:path";

afterEach(cleanup);

const fixture = (n: string): unknown => JSON.parse(readFileSync(join(import.meta.dirname, "../../core/test/fixtures", n), "utf8"));
const hr1 = () => fromCongressGov(fixture("congress-hr1.json"), fixture("congress-hr1-actions.json"), fixture("congress-hr1-summaries.json"), fixture("congress-hr1-cosponsors.json"));

describe("HistoryTab", () => {
  it("lists every distinct action, newest first, each date machine-readable", () => {
    render(<HistoryTab record={hr1()} />);
    const rows = within(screen.getByRole("list", { name: "Action history" })).getAllByRole("listitem");
    expect(rows).toHaveLength(55);
    expect(rows[0]!.textContent).toContain("Jul 4, 2025");
    expect(screen.getAllByText("Became Public Law No: 119-21.")).toHaveLength(1);
    expect(rows[0]!.querySelector("time")!.getAttribute("datetime")).toBe("2025-07-04");
  });

  it("shows the official wording verbatim and Not listed for a missing date", () => {
    render(<HistoryTab record={hr1234({ actions: [action("", "Undated action"), action("2026-03-04", "Introduced in House")] })} />);
    expect(screen.getByText("Not listed")).toBeTruthy();
    expect(screen.getByText("Not listed").hasAttribute("datetime")).toBe(false);
    expect(screen.getByText("Undated action")).toBeTruthy();
  });

  it("says when the list may be cut at the 250 limit, with the official record linked", () => {
    const many = hr1234({ actions: Array.from({ length: 250 }, (_, i) => action("2026-01-01", `Action ${i}`)) });
    render(<HistoryTab record={many} />);
    const line = screen.getByText(/Showing the most recent actions the/);
    expect(line.textContent).toBe("Showing the most recent actions the official record returned.");
    expect(within(line).getByRole("link", { name: "official record" }).getAttribute("href")).toBe(many.officialUrl);
  });

  it("does not show that line for a shorter list", () => {
    render(<HistoryTab record={hr1234()} />);
    expect(screen.queryByText(/most recent actions/)).toBeNull();
  });

  it("empty: says the record lists no actions", () => {
    render(<HistoryTab record={hr1234({ actions: [] })} />);
    expect(screen.getByText("The official record lists no actions for this bill yet.")).toBeTruthy();
    expect(screen.queryByRole("list", { name: "Action history" })).toBeNull();
  });

  it("has a Related bills card that says it is not built yet", () => {
    render(<HistoryTab record={hr1234()} />);
    const card = screen.getByRole("region", { name: "Related bills" });
    expect(within(card).getByText("Related bills on this page are not built yet. The Sidebar panel finds related bills for the story you are reading.")).toBeTruthy();
  });
});
