import { expect, test } from "@playwright/test";

const READY = "Gemini Nano is downloaded and ready on this computer. It runs inside Chrome.";

test("available: the design's line, a full bar and Check this device", async ({ page }) => {
  await page.goto("/settings?model=available");
  await expect(page.getByRole("heading", { level: 1, name: "Settings" })).toBeVisible();
  await expect(page.getByText(READY)).toBeVisible();
  await expect(page.getByRole("progressbar", { name: "Download complete" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Check this device" })).toBeVisible();
});

test("downloadable: Get the on-device model walks 62%, getting ready, then ready", async ({ page }) => {
  await page.goto("/settings?model=downloadable");
  await expect(page.getByText(/Gemini Nano is not downloaded yet/)).toBeVisible();
  await page.getByRole("button", { name: "Get the on-device model" }).click();
  await expect(page.getByText("Gemini Nano is downloading: 62%. You can keep browsing.")).toBeVisible();
  await expect(page.getByText("Getting the model ready")).toBeVisible();
  await expect(page.getByText(READY)).toBeVisible();
});

test("a failed download says so and Try again starts it again", async ({ page }) => {
  await page.goto("/settings?model=fails");
  await page.getByRole("button", { name: "Get the on-device model" }).click();
  await expect(page.getByText("The download did not finish. Check your connection and free disk space, then try again.")).toBeVisible();
  await page.getByRole("button", { name: "Try again" }).click();
  await expect(page.getByText(/Gemini Nano is downloading/)).toBeVisible();
});

test("unavailable and no-interface say what is needed", async ({ page }) => {
  await page.goto("/settings?model=unavailable");
  await expect(page.getByText("This computer cannot run the on-device model")).toBeVisible();
  await expect(page.getByRole("link", { name: "Learn what is needed" })).toBeVisible();
  await page.goto("/settings?model=no-interface");
  await expect(page.getByText("Sidebar needs Google Chrome")).toBeVisible();
});

test("On-device only persists across a reload, and removes the cloud line", async ({ page }) => {
  await page.goto("/settings?model=unavailable");
  await expect(page.getByText("Sidebar can still read an article in the cloud. It asks you every time.")).toBeVisible();
  await page.getByRole("radiogroup", { name: "AI mode" }).getByRole("radio", { name: "On-device only" }).click();
  await expect(page.getByText("Sidebar is set to On-device only, so it will not use the cloud.")).toBeVisible();
  await page.reload();
  await expect(page.getByRole("radiogroup", { name: "AI mode" }).getByRole("radio", { name: "On-device only" })).toHaveAttribute("aria-checked", "true");
});

test("the privacy rows show the design's defaults and options in order", async ({ page }) => {
  await page.goto("/settings");
  await expect(page.getByRole("heading", { name: "Privacy and AI" })).toBeVisible(); // after the loading state
  const names = async (group: string) => page.getByRole("radiogroup", { name: group }).getByRole("radio").allTextContents();
  expect(await names("AI mode")).toEqual(["On-device only", "On-device first"]);
  expect(await names("Cloud consent")).toEqual(["Ask every time", "Always allow", "Never"]);
  expect(await names("Keep privacy ledger for")).toEqual(["7 days", "30 days", "Until cleared"]);
  await expect(page.getByRole("radiogroup", { name: "Keep privacy ledger for" }).getByRole("radio", { name: "30 days" })).toHaveAttribute("aria-checked", "true");
});

test("keyboard: Check this device, then the AI mode options", async ({ page }) => {
  await page.goto("/settings?model=available");
  await page.getByRole("button", { name: "Check this device" }).focus();
  await page.keyboard.press("Tab");
  await expect(page.getByRole("radiogroup", { name: "AI mode" }).getByRole("radio").first()).toBeFocused();
});

test("an unusable store shows one alert with Retry and no settings", async ({ page }) => {
  await page.goto("/settings?settings=broken");
  await expect(page.getByText("Could not read your settings on this device. Nothing was changed.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Retry" })).toBeVisible();
  await expect(page.getByRole("radiogroup", { name: "AI mode" })).toHaveCount(0);
});
