import { expect, test } from "@playwright/test";

test("the root address is the landing page, and Open the app goes to the docket", async ({ page }, info) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1, name: "The law behind the news, read privately." })).toBeVisible();
  await expect(page.getByRole("navigation", { name: "Main" })).toHaveCount(0);
  const open = page.getByRole("link", { name: "Open the app" }).first();
  await expect(open).toHaveAttribute("href", "/docket");
  if (info.project.name !== "phone") {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.screenshot({ path: "docs/qa/2026-11-30/landing-route-1440.png" });
  }
  await open.click();
  await expect(page).toHaveURL(/\/docket$/);
  await expect(page.getByRole("heading", { level: 1, name: "Your docket" })).toBeVisible();
});
