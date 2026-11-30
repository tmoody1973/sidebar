// @vitest-environment jsdom
import { cleanup, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { stageFromRecord } from "@sidebar/core";
import { OverviewTab } from "../src/bill/OverviewTab";
import { hr1234 } from "./billFixtures";

afterEach(cleanup);

const show = () => {
  const r = hr1234();
  const summarize = vi.fn(async () => ({ text: "Caps insulin costs.", where: "on-device" as const }));
  render(<OverviewTab record={r} stage={stageFromRecord(r)} summarize={summarize} />);
};

describe("OverviewTab", () => {
  it("shows the summary with the design's footer and its On-device badge", async () => {
    show();
    expect(await screen.findByText("Caps insulin costs.")).toBeTruthy();
    expect(screen.getByText("On-device")).toBeTruthy();
    const footer = screen.getByText(/Written from the/);
    expect(footer.textContent).toBe("Written from the official summary.");
    expect(within(footer).getByRole("link", { name: "official summary" }).getAttribute("href")).toBe(hr1234().officialUrl);
  });

  it("has honest placeholder cards with no badge, and no What this means for you card", () => {
    show();
    const ask = screen.getByRole("region", { name: "Ask about this bill" });
    expect(within(ask).getByText("Not built yet. You will be able to ask one question about this bill's official text. Sidebar will show exactly what it would send to the cloud and ask first.")).toBeTruthy();
    const take = screen.getByRole("region", { name: "Take action" });
    expect(within(take).getByText("Not built yet. It will show who represents you and link their official contact pages.")).toBeTruthy();
    expect(screen.queryByText("What this means for you")).toBeNull();
    for (const card of [ask, take]) {
      expect(within(card).queryByText(/On-device|Cloud|Lookup/)).toBeNull();
    }
  });
});
