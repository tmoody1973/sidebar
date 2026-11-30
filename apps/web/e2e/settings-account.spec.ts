import { expect, test } from "@playwright/test";

// Fake services only: Delete everything runs the real orchestration against fakes, never a real account.
test("Account and data shows who is signed in, Sign out, Export and Delete", async ({ page }) => {
  await page.goto("/settings");
  const card = page.getByRole("region", { name: "Account and data" });
  await expect(card.getByText("Signed in as reader@example.com.")).toBeVisible();
  for (const name of ["Sign out", "Export my data", "Delete everything"]) await expect(card.getByRole("button", { name })).toBeVisible();
});

test("Export my data downloads sidebar-my-data-2026-11-30.json that parses", async ({ page }) => {
  await page.clock.setFixedTime(new Date(2026, 10, 30, 12));
  await page.goto("/settings");
  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "Export my data" }).click();
  const file = await download;
  expect(file.suggestedFilename()).toBe("sidebar-my-data-2026-11-30.json");
  const path = await file.path();
  const json = JSON.parse(await (await import("node:fs/promises")).readFile(path, "utf8")) as Record<string, unknown>;
  expect(Object.keys(json)).toEqual(["exportedAt", "settings", "docket", "privacyLedger"]);
  expect((json.docket as unknown[]).length).toBeGreaterThan(0);
});

test("Delete everything: Cancel changes nothing", async ({ page }) => {
  await page.goto("/settings");
  await page.getByRole("button", { name: "Delete everything" }).click();
  const dialog = page.getByRole("alertdialog");
  await expect(dialog.getByRole("heading", { name: "Delete everything?" })).toBeVisible();
  await dialog.getByRole("button", { name: "Cancel" }).click();
  await expect(dialog).toBeHidden();
  await expect(page).toHaveURL(/\/settings$/);
});

test("Delete everything: confirming lands on an empty docket that says so", async ({ page }) => {
  await page.goto("/settings");
  await page.getByRole("radiogroup", { name: "AI mode" }).getByRole("radio", { name: "On-device only" }).click();
  await page.getByRole("button", { name: "Delete everything" }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Delete everything" }).click();
  await expect(page).toHaveURL(/\/docket\?deleted=1$/);
  await expect(page.getByText("Everything was deleted.")).toBeVisible();
  await expect(page.getByText("Your docket is empty")).toBeVisible();
  // This copy's settings went too: the AI mode is back to its default.
  await page.goto("/settings");
  await expect(page.getByRole("radiogroup", { name: "AI mode" }).getByRole("radio", { name: "On-device first" })).toHaveAttribute("aria-checked", "true");
});
