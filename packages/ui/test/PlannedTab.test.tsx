// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { PlannedTab } from "../src/bill/PlannedTab";
import { ab50, hr1234 } from "./billFixtures";

afterEach(cleanup);

describe("PlannedTab", () => {
  it("Second opinion: the design's heading, then plainly not built yet, with the official record link", () => {
    const r = hr1234();
    render(<PlannedTab tab="opinion" record={r} />);
    expect(screen.getByRole("heading", { name: "Two models read the same official summary" })).toBeTruthy();
    expect(screen.getByText("This tab is not built yet. It will compare what the on-device model and the cloud model each say the official summary does, and ask before anything is sent to the cloud.")).toBeTruthy();
    expect(screen.getByRole("link", { name: "Official record" }).getAttribute("href")).toBe(r.officialUrl);
  });

  it("Lobbying, federal bill: LDA.gov wording", () => {
    render(<PlannedTab tab="lobbying" record={hr1234()} />);
    expect(screen.getByRole("heading", { name: "Who reported lobbying on this bill" })).toBeTruthy();
    expect(screen.getByText("This tab is not built yet. It will list organizations whose federal lobbying reports at LDA.gov name this bill. Filings show who reported lobbying; they do not show a position or any effect on votes.")).toBeTruthy();
  });

  it("Lobbying, Wisconsin bill: says Wisconsin lobbying records are not part of Sidebar yet", () => {
    render(<PlannedTab tab="lobbying" record={ab50()} />);
    expect(screen.getByText("This tab is not built yet. Federal lobbying reports at LDA.gov cover bills in Congress; Wisconsin lobbying records are not part of Sidebar yet.")).toBeTruthy();
  });

  it("carries no badge, no table and no numbers", () => {
    const { container } = render(<PlannedTab tab="lobbying" record={hr1234()} />);
    expect(container.querySelector("table, [role=table]")).toBeNull();
    expect(container.textContent).not.toMatch(/\d/);
    expect(screen.queryByText(/On-device|Cloud|Lookup/)).toBeNull();
  });
});
