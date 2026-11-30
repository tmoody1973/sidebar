import { expect, test } from "@playwright/test";

test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(new Date(2026, 10, 30, 12));
});

test("History lists the official actions newest first", async ({ page }) => {
  await page.goto("/bill/us-119-hr-1234");
  await page.getByRole("tab", { name: "History" }).click();
  const rows = page.getByRole("list", { name: "Action history" }).getByRole("listitem");
  await expect(rows).toHaveCount(4);
  await expect(rows.first()).toContainText("Nov 19, 2026");
  await expect(rows.last()).toContainText("Mar 4, 2026");
  await expect(page.getByRole("region", { name: "Related bills" })).toBeVisible();
});

test("keyboard: End selects History from the Overview tab", async ({ page }) => {
  await page.goto("/bill/us-119-hr-1234");
  await page.getByRole("tab", { name: "Overview" }).focus();
  await page.keyboard.press("End");
  await expect(page.getByRole("tab", { name: "History" })).toHaveAttribute("aria-selected", "true");
  await expect(page.getByRole("heading", { name: "Action history" })).toBeVisible();
});

test("returning to Overview keeps the summary without asking again", async ({ page }) => {
  await page.goto("/bill/us-119-hr-1234");
  await expect(page.getByText("A sample summary.")).toBeVisible();
  await page.getByRole("tab", { name: "History" }).click();
  await expect(page.getByText("A sample summary.")).toBeHidden();
  await page.getByRole("tab", { name: "Overview" }).click();
  await expect(page.getByText("A sample summary.")).toBeVisible();
});

test("no horizontal overflow on History", async ({ page }) => {
  await page.goto("/bill/us-119-hr-1234");
  await page.getByRole("tab", { name: "History" }).click();
  await expect(page.getByRole("heading", { name: "Action history" })).toBeVisible();
  const wide = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(wide).toBeLessThanOrEqual(0);
});
