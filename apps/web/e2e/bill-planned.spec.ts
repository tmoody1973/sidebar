import { expect, test } from "@playwright/test";

test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(new Date(2026, 10, 30, 12));
});

test("Second opinion and Lobbying each say they are not built yet", async ({ page }) => {
  await page.goto("/bill/us-119-hr-1234");
  await page.getByRole("tab", { name: "Second opinion" }).click();
  await expect(page.getByRole("heading", { name: "Two models read the same official summary" })).toBeVisible();
  await expect(page.getByText(/This tab is not built yet\./)).toBeVisible();
  await page.getByRole("tab", { name: "Lobbying" }).click();
  await expect(page.getByRole("heading", { name: "Who reported lobbying on this bill" })).toBeVisible();
  await expect(page.getByText(/federal lobbying reports at LDA\.gov name this bill/)).toBeVisible();
});

test("a Wisconsin bill's Lobbying tab says Wisconsin records are not part of Sidebar yet", async ({ page }) => {
  await page.goto("/bill/wi-2025-ab-50");
  await page.getByRole("tab", { name: "Lobbying" }).click();
  await expect(page.getByText(/Wisconsin lobbying records are not part of Sidebar yet\./)).toBeVisible();
});
