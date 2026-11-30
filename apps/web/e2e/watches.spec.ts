import { expect, test, type Page } from "@playwright/test";

test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(new Date(2026, 10, 30, 12));
});

const SHOT = (name: string) => `docs/qa/2026-11-30/3a-watches-${name}.png`;
const card = (page: Page, name: string) => page.getByRole("region").or(page.locator("section")).filter({ has: page.getByRole("heading", { level: 2, name, exact: true }) });

async function open(page: Page, query = "") {
  await page.goto(`/watches${query}`);
  await expect(page.getByRole("heading", { level: 1, name: "Topic watches" })).toBeVisible();
}
async function openReady(page: Page) {
  await open(page);
  await expect(page.getByRole("link", { name: "SB 212 · Local rent regulation authority" })).toBeVisible();
  await expect(page.getByRole("link", { name: "S. 456 · Prescription Price Transparency Act" })).toBeVisible();
}

test("shows the two designed watches with their meta lines, tags and rows", async ({ page }) => {
  await openReady(page);
  await expect(page.getByText("Follow an issue without knowing a bill number. Checked every night.")).toBeVisible();
  await expect(page.getByRole("heading", { level: 2, name: "Rent increases and tenant notice" })).toBeVisible();
  await expect(page.getByRole("heading", { level: 2, name: "Insulin prices" })).toBeVisible();
  await expect(page.getByText("Congress and Wisconsin · last checked today, 2:00 AM · from an article you read Nov 24")).toBeVisible();
  await expect(page.getByText("Congress · last checked today, 2:00 AM", { exact: true })).toBeVisible();
  const rent = card(page, "Rent increases and tenant notice");
  const ins = card(page, "Insulin prices");
  await expect(rent.locator("[data-match]").filter({ hasText: "SB 212" }).getByText("New", { exact: true })).toBeVisible();
  await expect(rent.locator("[data-match]").filter({ hasText: "AB 50" }).getByText("Moved", { exact: true })).toBeVisible();
  await expect(ins.locator("[data-match]").filter({ hasText: "H.R. 1234" }).getByText("Moved", { exact: true })).toBeVisible();
  await expect(ins.locator("[data-match]").filter({ hasText: "S. 456" }).getByText("New", { exact: true })).toBeVisible();
  await expect(ins.getByText("U.S. House · Reported by committee Nov 19")).toBeVisible();
  await expect(ins.getByText("U.S. Senate · Introduced Oct 2")).toBeVisible();
});

test("creating a watch from a few words says what it found and adds a card", async ({ page }) => {
  await openReady(page);
  await page.getByRole("textbox", { name: "Keywords" }).fill("school funding");
  await page.getByRole("button", { name: "Create watch" }).click();
  await expect(page.getByRole("status").filter({ hasText: 'Watching "School funding". 2 matching bills found now.' })).toBeVisible();
  const created = card(page, "School funding");
  await expect(created.getByRole("link", { name: "H.R. 2210 · School Meals Expansion Act" })).toBeVisible();
  await expect(created.getByText("Congress and Wisconsin · last checked today, 12:00 PM", { exact: true })).toBeVisible();
});

test("a lawmaker's name gets a message and no watch", async ({ page }) => {
  await openReady(page);
  await page.getByRole("textbox", { name: "Keywords" }).fill("Tammy Baldwin");
  await page.getByRole("button", { name: "Create watch" }).click();
  await expect(page.getByRole("alert")).toHaveText(`"Tammy Baldwin" looks like a lawmaker's name. Topic watches follow issues, not people.`);
  await expect(page.getByRole("heading", { level: 2 })).toHaveCount(2);
});

test("Dismiss removes a match", async ({ page }) => {
  await openReady(page);
  await page.getByRole("button", { name: 'Dismiss SB 212 from "Rent increases and tenant notice"' }).click();
  await expect(page.getByRole("link", { name: /SB 212/ })).toHaveCount(0);
  await expect(page.getByRole("link", { name: /AB 50/ })).toBeVisible();
});

test("Add to docket saves a bill and says only the number was sent", async ({ page }) => {
  await openReady(page);
  await card(page, "Insulin prices").locator("[data-match]").filter({ hasText: "H.R. 1234" }).getByRole("button", { name: "Add to docket" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Saved H.R. 1234. Only the bill number was sent." })).toBeVisible();
  await expect(card(page, "Insulin prices").locator("[data-match]").filter({ hasText: "H.R. 1234" }).getByRole("button", { name: "In your docket" })).toBeDisabled();
});

test("Pause becomes Resume", async ({ page }) => {
  await openReady(page);
  const ins = card(page, "Insulin prices");
  await ins.getByRole("button", { name: "Pause" }).click();
  await expect(ins.getByRole("button", { name: "Resume" })).toBeVisible();
  await expect(ins.getByText("Congress · last checked today, 2:00 AM · paused")).toBeVisible();
});

test("Delete asks first, then removes the watch", async ({ page }) => {
  await openReady(page);
  await card(page, "Insulin prices").getByRole("button", { name: "Delete" }).click();
  const dialog = page.getByRole("alertdialog");
  await expect(dialog.getByText('Delete the watch "Insulin prices"?')).toBeVisible();
  await dialog.getByRole("button", { name: "Delete" }).click();
  await expect(page.getByRole("heading", { level: 2, name: "Insulin prices" })).toHaveCount(0);
  await expect(page.getByRole("heading", { level: 2, name: "Rent increases and tenant notice" })).toBeVisible();
});

test("the keyboard reaches Keywords, Where, Create watch, then each card's controls in order", async ({ page }) => {
  await openReady(page);
  await page.getByRole("textbox", { name: "Keywords" }).focus();
  const focused = () => page.evaluate(() => {
    const el = document.activeElement as HTMLElement | null;
    return el?.getAttribute("aria-label") ?? el?.textContent?.trim() ?? "";
  });
  const order: string[] = [];
  for (let i = 0; i < 9; i++) {
    order.push(await focused());
    await page.keyboard.press("Tab");
  }
  expect(order[0]).toBe("");
  expect(order.slice(1, 3)).toEqual([expect.stringContaining("Congress and Wisconsin"), "Create watch"]);
  // SB 212 and AB 50 are already in the fake docket, so their disabled "In your docket" buttons are skipped.
  expect(order.slice(3)).toEqual([
    "Pause",
    "Delete",
    "SB 212 · Local rent regulation authority",
    'Dismiss SB 212 from "Rent increases and tenant notice"',
    "AB 50 · Notice period for rent increases",
    'Dismiss AB 50 from "Rent increases and tenant notice"',
  ]);
});

test("every control is at least 44 px tall", async ({ page }) => {
  await openReady(page);
  const small = await page.evaluate(() =>
    [...document.querySelectorAll("main button, main input, main a[href]")]
      .map((el) => ({ name: (el.getAttribute("aria-label") ?? el.textContent ?? "").trim(), h: el.getBoundingClientRect().height }))
      .filter((c) => c.h > 0 && c.h < 43.5),
  );
  expect(small).toEqual([]);
});

test("screenshots: success on both sizes; loading, empty and error on desktop", async ({ page }, info) => {
  await openReady(page);
  await page.screenshot({ path: SHOT(info.project.name), fullPage: true });
  if (info.project.name !== "desktop") return;
  for (const state of ["loading", "empty", "error"] as const) {
    await open(page, `?fake=${state}`);
    if (state === "loading") await expect(page.getByText("Loading your topic watches…")).toBeVisible();
    if (state === "empty") await expect(page.getByText("You have no topic watches yet")).toBeVisible();
    if (state === "error") await expect(page.getByText("Could not load your topic watches")).toBeVisible();
    await page.screenshot({ path: SHOT(state), fullPage: true });
  }
});
