import { expect, test, type Page } from "@playwright/test";

// Requests made after the page has loaded. Setting a location or typing personal context must make none (rule 2).
function recordRequests(page: Page): string[] {
  const seen: string[] = [];
  page.on("request", (r) => seen.push(r.url()));
  return seen;
}

test("a location is set from the dialog, shown in the help line, and kept after a reload, with no request", async ({ page }) => {
  await page.goto("/settings");
  await expect(page.getByText("Used to show your legislators. Not set.")).toBeVisible();
  const requests = recordRequests(page);
  await page.getByRole("button", { name: /Change/ }).click();
  const dialog = page.getByRole("dialog", { name: "Your location" });
  await dialog.getByRole("button", { name: /U.S. House district/ }).click();
  await page.getByRole("option", { name: "4", exact: true }).click();
  await dialog.getByRole("button", { name: /Assembly district/ }).click();
  await page.getByRole("option", { name: "21", exact: true }).click();
  await dialog.getByRole("button", { name: "Save" }).click();
  await expect(page.getByText("Used to show your legislators. Wisconsin, WI-4 · Assembly 21.")).toBeVisible();
  expect(requests).toEqual([]);
  await page.reload();
  await expect(page.getByText("Used to show your legislators. Wisconsin, WI-4 · Assembly 21.")).toBeVisible();
});

test("personal context is saved on this device, survives a reload, and is never sent", async ({ page }) => {
  await page.goto("/settings");
  const box = page.getByRole("textbox");
  await expect(box).toBeEnabled();
  const requests = recordRequests(page);
  await box.fill("I rent an apartment in Milwaukee and have two kids in public school.");
  await expect(page.getByText("Saved on this device.")).toBeVisible(); // 800 ms after typing stops
  expect(requests).toEqual([]);
  await page.reload();
  await expect(box).toHaveValue("I rent an apartment in Milwaukee and have two kids in public school.");
  expect(await page.evaluate(() => Object.keys(localStorage).includes("ledger") ? localStorage.getItem("ledger") : "")).not.toContain("Milwaukee");
});

test("the rows with no effect yet say so and cannot be chosen", async ({ page }) => {
  await page.goto("/settings");
  await expect(page.getByText("Not built yet. Panels will use this to choose what shows first.")).toBeVisible();
  await expect(page.getByRole("radiogroup", { name: "View" }).getByRole("radio", { name: "Journalist" })).toBeDisabled();
  await expect(page.getByText("Set in the Sidebar extension.")).toBeVisible();
  await expect(page.getByRole("radiogroup", { name: "Alerts" }).getByRole("radio", { name: "Weekly digest" })).toBeDisabled();
});

test("no horizontal overflow of the settings page", async ({ page }) => {
  await page.goto("/settings");
  await expect(page.getByRole("heading", { name: "Personal context" })).toBeVisible();
  const { scrollWidth, innerWidth } = await page.evaluate(() => ({ scrollWidth: document.documentElement.scrollWidth, innerWidth: window.innerWidth }));
  expect(scrollWidth).toBeLessThanOrEqual(innerWidth);
});
