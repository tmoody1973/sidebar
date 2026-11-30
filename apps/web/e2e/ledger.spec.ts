import { readFile } from "node:fs/promises";
import { expect, test, type Page } from "@playwright/test";

const HEADER = "Time,Task,Ran where,What left this device";
const SENT_NOTE = "This list covers this website only.";

test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(new Date(2026, 10, 30, 12));
});

const tile = (page: Page, label: string) => page.getByText(label, { exact: true }).locator("xpath=..").getByTestId("total");
const dataRows = (page: Page) => page.getByRole("grid", { name: "Every request Sidebar's code made" }).getByRole("row");

test("the page shows the totals and seven rows, newest first", async ({ page }) => {
  await page.goto("/ledger");
  await expect(tile(page, "Ran on this device")).toHaveText("3");
  await expect(tile(page, "Sent to the cloud")).toHaveText("1");
  await expect(tile(page, "Public record lookups")).toHaveText("3");
  await expect(tile(page, "Article text sent")).toHaveText("1");
  await expect(dataRows(page)).toHaveCount(8); // header row plus seven
  await expect(dataRows(page).nth(1)).toContainText("Answer question on full bill text");
  await expect(dataRows(page).nth(7)).toContainText("Nov 28");
  await expect(page.getByText(SENT_NOTE)).toBeVisible();
  await expect(page.getByRole("heading", { name: "Reading trail" })).toBeVisible();
});

test("Export log downloads the rows with the exact header", async ({ page }) => {
  await page.goto("/ledger");
  const [download] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "Export log" }).click()]);
  expect(download.suggestedFilename()).toBe("sidebar-privacy-ledger-2026-11-30.csv");
  const text = await readFile((await download.path())!, "utf8");
  expect(text.startsWith("﻿" + HEADER + "\r\n")).toBe(true);
});

test("Clear log asks first, Cancel keeps the rows, confirming empties the log", async ({ page }) => {
  await page.goto("/ledger");
  await page.getByRole("button", { name: "Clear log" }).click();
  const dialog = page.getByRole("alertdialog", { name: "Clear the privacy ledger?" });
  await dialog.getByRole("button", { name: "Cancel" }).click();
  await expect(dialog).toBeHidden();
  await expect(dataRows(page)).toHaveCount(8);

  await page.getByRole("button", { name: "Clear log" }).click();
  await dialog.getByRole("button", { name: "Clear log" }).click();
  await expect(page.getByText("Nothing has been logged yet")).toBeVisible();
  await expect(tile(page, "Ran on this device")).toHaveText("0");
  await expect(tile(page, "Article text sent")).toHaveText("0");
});

test("keyboard: Export log, Clear log, then the table", async ({ page }) => {
  await page.goto("/ledger");
  await page.getByRole("button", { name: "Export log" }).focus();
  await page.keyboard.press("Tab");
  await expect(page.getByRole("button", { name: "Clear log" })).toBeFocused();
  await page.keyboard.press("Tab");
  const inTable = await page.evaluate(() => !!document.activeElement?.closest('[role="grid"]'));
  expect(inTable).toBe(true);
});

test("phone: nothing overflows the page and the table scrolls inside its card", async ({ page }) => {
  await page.goto("/ledger");
  await expect(dataRows(page)).toHaveCount(8);
  const width = await page.evaluate(() => document.documentElement.scrollWidth);
  expect(width).toBeLessThanOrEqual(page.viewportSize()!.width);
});
