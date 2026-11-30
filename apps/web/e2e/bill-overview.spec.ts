import { expect, test } from "@playwright/test";

test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(new Date(2026, 10, 30, 12));
});

const BILL = "/bill/us-119-hr-1234";

test("the Overview shows the header line, five stage dates, the summary badge and the two placeholder cards", async ({ page }) => {
  await page.goto(BILL);
  await expect(page.getByRole("heading", { level: 1, name: "H.R. 1234 · Insulin Price Cap Act" })).toBeVisible();
  await expect(page.getByText("U.S. House · 119th Congress", { exact: true })).toBeVisible();
  await expect(page.getByText("Sponsor: Rep. Dana Whitfield · 42 cosponsors · House Committee on Energy and Commerce")).toBeVisible();
  const dates = page.locator("[data-stage-date]");
  await expect(dates).toHaveText(["Mar 4, 2026", "Nov 19, 2026", "Not yet", "", ""]);
  await expect(page.getByText("On-device", { exact: true })).toBeVisible();
  await expect(page.getByRole("region", { name: "Ask about this bill" })).toBeVisible();
  await expect(page.getByRole("region", { name: "Take action" })).toBeVisible();
  await expect(page.getByText("What this means for you")).toHaveCount(0);
});

test("keyboard: Tab reaches Share, Official record, then the selected tab; ArrowRight selects Second opinion", async ({ page }) => {
  await page.goto(BILL);
  await page.getByRole("link", { name: "Back to docket" }).focus();
  await page.keyboard.press("Tab");
  await expect(page.getByRole("button", { name: "Share" })).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(page.getByRole("link", { name: "Official record" }).first()).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(page.getByRole("tab", { name: "Overview" })).toBeFocused();
  await page.keyboard.press("ArrowRight");
  await expect(page.getByRole("tab", { name: "Second opinion" })).toHaveAttribute("aria-selected", "true");
});

test("no horizontal overflow, and every control is at least 44px tall", async ({ page }) => {
  await page.goto(BILL);
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  const wide = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(wide).toBeLessThanOrEqual(0);
  for (const name of ["Share", "Overview", "Second opinion", "Lobbying", "History"]) {
    const box = await page.getByRole(name === "Share" ? "button" : "tab", { name }).boundingBox();
    expect(box!.height, name).toBeGreaterThanOrEqual(44);
  }
});

test("a bill that is not found and a failed lookup show their states", async ({ page }) => {
  await page.goto("/bill/us-119-s-999");
  await expect(page.getByRole("heading", { name: "No official record matches this bill" })).toBeVisible();
  await page.goto("/bill/wi-2025-ab-404");
  await expect(page.getByRole("heading", { name: "Could not reach the official record" })).toBeVisible();
});
