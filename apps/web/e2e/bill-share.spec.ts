import { expect, test } from "@playwright/test";

const BILL = "/bill/us-119-hr-1234";

test.beforeEach(async ({ page, context }) => {
  await page.clock.setFixedTime(new Date(2026, 10, 30, 12));
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
});

test("Share copies the bare link, and the page makes no outside request", async ({ page }) => {
  const outside: string[] = [];
  page.on("request", (r) => {
    const url = new URL(r.url());
    if (url.origin !== "http://localhost:4173" && !r.url().startsWith("data:")) outside.push(r.url());
  });
  await page.goto(BILL);
  await expect(page.getByText("A sample summary.")).toBeVisible();
  const before = outside.length;
  await page.getByRole("button", { name: "Share" }).click();
  await page.getByRole("menuitem", { name: "Copy link to this page" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Link copied." })).toHaveText("Link copied. It holds only the bill number.");
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe("http://localhost:4173/bill/us-119-hr-1234");
  expect(outside.length).toBe(before);
});

test("Share copies the context paragraph and a citation", async ({ page }) => {
  await page.goto(BILL);
  await page.getByRole("button", { name: "Share" }).click();
  await page.getByRole("menuitem", { name: "Copy context paragraph" }).click();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toContain("Official record:");
  await page.getByRole("button", { name: "Share" }).click();
  await page.getByRole("menuitem", { name: "APA style" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Citation copied." })).toBeVisible();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe("Insulin Price Cap Act, H.R. 1234, 119th Cong. (2026). https://www.congress.gov/");
});

test("Escape closes the menu and focus returns to Share", async ({ page }) => {
  await page.goto(BILL);
  const share = page.getByRole("button", { name: "Share" });
  await share.focus();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("menu")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("menu")).toHaveCount(0);
  await expect(share).toBeFocused();
});
