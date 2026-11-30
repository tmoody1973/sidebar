// @vitest-environment jsdom
import { cleanup, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { AppShell, navItems } from "../src/shell/AppShell";

afterEach(cleanup);

const items = navItems({ docket: "/", watches: "/watches", ledger: "/ledger", settings: "/settings" });

describe("AppShell brand lockup", () => {
  it("shows the mark (aria-hidden) and the real text Sidebar", () => {
    render(<AppShell current="docket" items={items}>body</AppShell>);
    const nav = screen.getByRole("navigation", { name: "Main" });
    expect(nav.textContent).toContain("Sidebar");
    expect(nav.querySelector("svg[data-brand-mark]")?.getAttribute("aria-hidden")).toBe("true");
  });
});

describe("AppShell", () => {
  it("lists four links in design order with the given hrefs", () => {
    render(<AppShell current="ledger" items={items}>body</AppShell>);
    const links = within(screen.getByRole("navigation", { name: "Main" })).getAllByRole("link");
    expect(links.map((l) => l.textContent)).toEqual(["Docket", "Topic watches", "Privacy ledger", "Settings"]);
    expect(links.map((l) => l.getAttribute("href"))).toEqual(["/", "/watches", "/ledger", "/settings"]);
  });
  it("marks only the current page and keeps every link 44 px tall", () => {
    render(<AppShell current="ledger" items={items}>body</AppShell>);
    const links = within(screen.getByRole("navigation", { name: "Main" })).getAllByRole("link");
    expect(links.filter((l) => l.getAttribute("aria-current") === "page").map((l) => l.textContent)).toEqual(["Privacy ledger"]);
    for (const l of links) expect(l.className).toContain("min-h-11");
  });
  it("marks nothing current when current is null", () => {
    render(<AppShell current={null} items={items}>body</AppShell>);
    expect(document.querySelector("[aria-current]")).toBeNull();
  });
  it("puts note and account inside the nav, content in main, message as a status", () => {
    render(
      <AppShell current="docket" items={items} note={<span>the note</span>} account={<span>the account</span>} message="Signed in.">
        <h1>Page</h1>
      </AppShell>,
    );
    const nav = screen.getByRole("navigation", { name: "Main" });
    expect(within(nav).getByText("the note")).toBeTruthy();
    expect(within(nav).getByText("the account")).toBeTruthy();
    expect(within(screen.getByRole("main")).getByRole("heading", { name: "Page" })).toBeTruthy();
    expect(within(screen.getByRole("status")).getByText("Signed in.")).toBeTruthy();
  });
  it("renders no status when there is no message", () => {
    render(<AppShell current="docket" items={items}>x</AppShell>);
    expect(screen.queryByRole("status")).toBeNull();
  });
});
