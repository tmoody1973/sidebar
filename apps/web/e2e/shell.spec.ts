import { expect, test, type Page } from "@playwright/test";

test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(new Date(2026, 10, 30, 12));
});

const nav = (page: Page) => page.getByRole("navigation", { name: "Main" });
const currentItem = (page: Page) => nav(page).locator('a[aria-current="page"]');

const PAGES: { path: string; heading: string; current: string | null }[] = [
  { path: "/ledger", heading: "Privacy ledger", current: "Privacy ledger" },
  { path: "/watches", heading: "Topic watches", current: "Topic watches" },
  { path: "/settings", heading: "Settings", current: "Settings" },
  { path: "/nope", heading: "Page not found", current: null },
];

for (const { path, heading, current } of PAGES) {
  test(`direct load of ${path} shows its heading and current item`, async ({ page }) => {
    await page.goto(path);
    await expect(page.getByRole("heading", { level: 1, name: heading })).toBeVisible();
    if (current) await expect(currentItem(page)).toHaveText(current);
    else await expect(currentItem(page)).toHaveCount(0);
  });
}

test("a bill page keeps Docket current", async ({ page }) => {
  await page.goto("/bill/us-119-hr-1234");
  await expect(page.getByRole("link", { name: "Back to docket" })).toBeVisible();
  await expect(currentItem(page)).toHaveText("Docket");
});

test("clicking Privacy ledger lands on /ledger", async ({ page }) => {
  await page.goto("/watches");
  await nav(page).getByRole("link", { name: "Privacy ledger" }).click();
  await expect(page).toHaveURL(/\/ledger$/);
  await expect(page.getByRole("heading", { level: 1, name: "Privacy ledger" })).toBeVisible();
});

test("the placeholder page says plainly that it is not built yet", async ({ page }) => {
  await page.goto("/watches");
  await expect(page.getByText("Topic watches are not built yet.")).toBeVisible();
  await expect(page.getByRole("link", { name: "Go to your docket" })).toHaveAttribute("href", "/docket");
});

test("keyboard: Tab walks the four nav links, then the page's first control", async ({ page }) => {
  await page.goto("/watches");
  await expect(page.getByRole("heading", { level: 1, name: "Topic watches" })).toBeVisible();
  for (const name of ["Docket", "Topic watches", "Privacy ledger", "Settings"]) {
    await page.keyboard.press("Tab");
    await expect(nav(page).getByRole("link", { name })).toBeFocused();
  }
  await page.keyboard.press("Tab");
  await expect(nav(page).getByRole("link", { name: "Get the extension" })).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(nav(page).getByRole("button", { name: "Sign out" })).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(page.getByRole("link", { name: "Go to your docket" })).toBeFocused();
});

test("every nav link is at least 44 px tall", async ({ page }) => {
  await page.goto("/watches");
  for (const link of await nav(page).getByRole("link").all()) {
    const box = await link.boundingBox();
    expect(box?.height).toBeGreaterThanOrEqual(44);
  }
});

test("phone: the nav stacks above the heading and nothing overflows the page", async ({ page }, info) => {
  test.skip(info.project.name !== "phone", "phone only");
  for (const path of ["/watches", "/settings", "/nope", "/ledger", "/docket"]) {
    await page.goto(path);
    const h1 = page.getByRole("heading", { level: 1 });
    await expect(h1).toBeVisible();
    const navBox = await nav(page).boundingBox();
    const h1Box = await h1.boundingBox();
    expect(navBox!.y).toBeLessThan(h1Box!.y);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375);
  }
});
