import { readFile } from "node:fs/promises";
import { expect, test, type Page } from "@playwright/test";

test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(new Date(2026, 10, 30, 12));
});

const rowFor = (page: Page, number: string) => page.getByRole("row").filter({ has: page.getByRole("link", { name: number, exact: true }) });
const addDialog = (page: Page) => page.getByRole("dialog", { name: "Add bill by number" });

async function openAdd(page: Page, text: string) {
  await page.getByRole("button", { name: "Add bill by number" }).click();
  const dialog = addDialog(page);
  await dialog.getByRole("textbox", { name: "Bill number" }).fill(text);
  await dialog.getByRole("button", { name: "Add to docket" }).click();
  return dialog;
}

async function waitForDocket(page: Page) {
  await page.goto("/docket");
  await expect(page.getByRole("heading", { level: 1, name: "Your docket" })).toBeVisible();
  await expect(page.getByText("7 bills saved.")).toBeVisible();
}

test("shows three topic groups and the two changed lines", async ({ page }) => {
  await waitForDocket(page);
  await expect(page.getByRole("heading", { level: 2, name: "Education" })).toBeVisible();
  await expect(page.getByRole("heading", { level: 2, name: "Health" })).toBeVisible();
  await expect(page.getByRole("heading", { level: 2, name: "No official topic" })).toBeVisible();
  const strip = page.getByRole("region", { name: "Changed since you last looked" });
  await expect(strip.getByText("Moved: Introduced → Reported by committee, Nov 19")).toBeVisible();
  await expect(strip.getByText("New: Public hearing held, Nov 24")).toBeVisible();
});

test("search and the Federal filter narrow the list", async ({ page }) => {
  await waitForDocket(page);
  const search = page.getByRole("searchbox", { name: "Search docket" });
  await search.fill("insulin");
  await expect(page.getByRole("row").filter({ hasText: "Insulin Price Cap Act" })).toHaveCount(1);
  await expect(page.getByRole("link", { name: "AB 50", exact: true })).toHaveCount(0);
  await search.fill("");
  await page.getByRole("radio", { name: "Federal" }).click();
  const tables = page.getByRole("grid");
  await expect(tables.getByRole("link", { name: /^(H\.R\.|S\.) / })).toHaveCount(3);
  await expect(tables.getByRole("link", { name: "AB 50", exact: true })).toHaveCount(0);
});

test("the stage filter keeps only bills at that stage", async ({ page }) => {
  await waitForDocket(page);
  await page.getByRole("button", { name: /Stage: any/ }).click();
  await page.getByRole("option", { name: "In committee" }).click();
  await expect(page.getByRole("button", { name: /Stage: In committee/ })).toBeVisible();
  await expect(page.getByRole("link", { name: "AB 50", exact: true })).toBeVisible();
  await expect(page.getByRole("link", { name: "H.R. 2210", exact: true })).toHaveCount(0);
});

test("adding a bill that is already saved says so and does not look it up", async ({ page }) => {
  await waitForDocket(page);
  const dialog = await openAdd(page, "AB 50");
  await expect(dialog.getByText("AB 50, Wisconsin 2025–2026 session is already in your docket.")).toBeVisible();
});

test("adding a bill the official record does not have says so", async ({ page }) => {
  await waitForDocket(page);
  const dialog = await openAdd(page, "S. 999");
  await expect(dialog.getByText("The official record has no S. 999, 119th Congress. Check the number.")).toBeVisible();
});

test("adding H.R. 5 saves it and announces it", async ({ page }) => {
  await waitForDocket(page);
  await openAdd(page, "H.R. 5");
  await expect(addDialog(page)).toHaveCount(0);
  await expect(page.getByRole("status").filter({ hasText: "Saved H.R. 5. Only the bill number was sent." })).toBeVisible();
  await expect(page.getByText("Sample Records Act")).toBeVisible();
  await expect(page.getByText("8 bills saved.")).toBeVisible();
});

test("Download CSV writes the BOM, the header and every saved bill", async ({ page }) => {
  await waitForDocket(page);
  const [download] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "Download CSV" }).click()]);
  expect(download.suggestedFilename()).toBe("sidebar-docket-2026-11-30.csv");
  const text = await readFile((await download.path())!, "utf8");
  expect(text.startsWith("﻿Bill,Title,Where,Stage,Last action date,Last action,Topic,Official record\r\n")).toBe(true);
  expect(text.trimEnd().split("\r\n")).toHaveLength(8);
});

test("a remove that fails puts the row back with a message", async ({ page }) => {
  await waitForDocket(page);
  await page.getByRole("button", { name: "Remove SB 212 from your docket" }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Remove" }).click();
  await expect(page.getByText("Could not remove SB 212. Try again.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Remove SB 212 from your docket" })).toBeVisible();
});

test("a remove that works takes the row away", async ({ page }) => {
  await waitForDocket(page);
  await page.getByRole("button", { name: "Remove AB 118 from your docket" }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Remove" }).click();
  await expect(page.getByRole("button", { name: "Remove AB 118 from your docket" })).toHaveCount(0);
  await expect(page.getByText("6 bills saved.")).toBeVisible();
});

test("after a confirmed remove, focus lands on the next row's number link", async ({ page }) => {
  await waitForDocket(page);
  await page.getByRole("button", { name: "Remove AB 50 from your docket" }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Remove" }).click();
  await expect(page.getByRole("button", { name: "Remove AB 50 from your docket" })).toHaveCount(0);
  await expect(page.getByRole("grid", { name: "No official topic" }).getByRole("link", { name: "AB 118", exact: true })).toBeFocused();
});

test("after a failed remove, focus returns to that row's Remove button", async ({ page }) => {
  await waitForDocket(page);
  await page.getByRole("button", { name: "Remove SB 212 from your docket" }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Remove" }).click();
  await expect(page.getByText("Could not remove SB 212. Try again.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Remove SB 212 from your docket" })).toBeFocused();
});

test("keyboard: Tab into a table, arrow to the Remove cell, Tab into it, Enter opens the dialog, Escape returns focus", async ({ page }) => {
  await waitForDocket(page);
  await page.getByRole("button", { name: /Stage: any/ }).focus();
  await page.keyboard.press("Tab"); // the first row of the first table (Education: H.R. 2210)
  const remove = page.getByRole("button", { name: "Remove H.R. 2210 from your docket" });
  const cell = page.getByRole("gridcell", { name: "Remove" }).first();
  for (let i = 0; i < 8 && !(await cell.evaluate((el) => el === document.activeElement)); i += 1) await page.keyboard.press("ArrowRight");
  await expect(cell).toBeFocused();
  await page.keyboard.press("Tab"); // React Aria moves from a grid cell into its one control
  await expect(remove).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("alertdialog", { name: "Remove H.R. 2210 from your docket?" })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("alertdialog")).toHaveCount(0);
  await expect(remove).toBeFocused();
});

test("clicking a row opens the bill page", async ({ page }) => {
  await waitForDocket(page);
  await rowFor(page, "H.R. 1234").getByText("Insulin Price Cap Act").click();
  await expect(page).toHaveURL(/\/bill\/us-119-hr-1234$/);
});

test("keyboard order after the navigation: Download CSV, Add, strip links, search, jurisdiction, stage, first row of each group", async ({ page }) => {
  await waitForDocket(page);
  // The navigation ends with the extension link and Sign out; the page's own controls follow it.
  await page.getByRole("navigation", { name: "Main" }).getByRole("button", { name: "Sign out" }).focus();
  const seen: string[] = [];
  for (let i = 0; i < 8; i += 1) {
    await page.keyboard.press("Tab");
    seen.push(await page.evaluate(() => {
      const el = document.activeElement as HTMLElement | null;
      return `${el?.getAttribute("role") ?? el?.tagName.toLowerCase()}:${(el?.getAttribute("aria-label") ?? el?.textContent ?? "").trim().slice(0, 12)}`;
    }));
  }
  // The jurisdiction group is one radio group (arrow keys move inside it) and each topic table is one grid (arrow keys reach Remove).
  expect(seen).toEqual(["button:Download CSV", "button:Add bill by ", "a:AB 50 · Noti", "a:H.R. 1234 · ", "input:", "radio:All", "button:Stage", "row:H.R. 2210Sch"]);
});

for (const state of ["loading", "empty", "error"] as const) {
  test(`?fake=${state} shows its state`, async ({ page }) => {
    await page.goto(`/docket?fake=${state}`);
    const copy = {
      loading: "Checking each saved bill against the official record…",
      empty: "Your docket is empty",
      error: "Could not load your docket",
    }[state];
    await expect(page.getByText(copy)).toBeVisible();
  });
}

for (const [width, height] of <[number, number][]>[
  [1126, 797],
  [1024, 768],
]) {
  test(`the table fits its card at ${width}px wide`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await waitForDocket(page);
    const grids = page.getByRole("grid");
    for (let g = 0; g < (await grids.count()); g++) {
      const grid = grids.nth(g);
      const card = grid.locator("xpath=ancestor::*[contains(@class,'rounded-xl')][1]");
      const cardBox = (await card.boundingBox())!;
      const buttons = grid.locator("[data-remove-for]");
      expect(await buttons.count()).toBeGreaterThan(0);
      for (let i = 0; i < (await buttons.count()); i++) {
        const box = (await buttons.nth(i).boundingBox())!;
        expect(box.x).toBeGreaterThanOrEqual(cardBox.x);
        expect(box.x + box.width).toBeLessThanOrEqual(cardBox.x + cardBox.width);
      }
      const overflows = await card.evaluate(
        (el) => [el, ...el.querySelectorAll("*")].filter((n) => !n.closest("thead") && n.scrollWidth > n.clientWidth + 1 && getComputedStyle(n).display !== "inline").map((n) => `${n.tagName}.${String(n.className).slice(0,60)} ${n.scrollWidth}>${n.clientWidth}`),
      );
      expect(overflows).toEqual([]);
    }
    if (width === 1126) await page.screenshot({ path: "docs/qa/2026-11-30/0c-docket-1126.png" });
  });
}

test("no horizontal overflow of the page", async ({ page }) => {
  await waitForDocket(page);
  const width = page.viewportSize()!.width;
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
  for (const b of await page.getByRole("button").all()) {
    const box = await b.boundingBox();
    if (box && box.height > 0) expect(box.height, await b.evaluate((el) => el.outerHTML.slice(0, 160))).toBeGreaterThanOrEqual(43.5);
  }
});
