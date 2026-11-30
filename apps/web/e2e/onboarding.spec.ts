import { expect, test, type Page } from "@playwright/test";

const DOWNLOAD_URL = "https://sidebar-law.web.app/download/sidebar-extension-0.1.0.zip";
const step = (page: Page, title: string) => page.getByRole("heading", { name: title }).locator("xpath=ancestor::section[1]");

test("the install page: the download button, the four steps in order, the requirements and the README link", async ({ page }) => {
  await page.goto("/setup");
  const block = page.getByRole("region", { name: "Install Sidebar in Chrome" });
  await expect(block.getByRole("link", { name: "Download Sidebar for Chrome" })).toHaveAttribute("href", DOWNLOAD_URL);
  await expect(block.getByRole("listitem")).toHaveText([
    "Download Sidebar for Chrome",
    "Unzip it.",
    "In Chrome, open chrome://extensions, turn on Developer mode, click Load unpacked and choose the unzipped folder.",
    "Pin Sidebar from the puzzle-piece menu, open a news story that names a bill, and click the Sidebar icon.",
  ]);
  await expect(block.getByText(/about 4 GB and needs about 22 GB of free disk space/)).toBeVisible();
  await expect(block.getByRole("link", { name: "Build it from the code" })).toHaveAttribute("href", "https://github.com/tmoody1973/sidebar#setup-for-judges");
});

test("the navigation and the empty docket both lead to the install page", async ({ page }) => {
  await page.goto("/docket?fake=empty");
  const nav = page.getByRole("navigation", { name: "Main" });
  await expect(nav.getByRole("link", { name: "Get the extension" })).toHaveAttribute("href", "/setup");
  await page.getByRole("main").getByRole("link", { name: "Get the extension" }).click();
  await expect(page).toHaveURL(/\/setup$/);
  await expect(page.getByRole("heading", { level: 1, name: "The law behind the news, read privately." })).toBeVisible();
  await expect(page.getByRole("navigation", { name: "Main" })).toHaveCount(0);
});

test("downloadable: the download walks to Done", async ({ page }) => {
  await page.goto("/setup?model=downloadable");
  await expect(step(page, "Check this computer").getByText("Done")).toBeVisible();
  await page.getByRole("button", { name: "Get the on-device model" }).click();
  await expect(page.getByRole("progressbar", { name: "Download 62 percent complete" })).toBeVisible();
  await expect(page.getByText("Downloading: 62%")).toBeVisible();
  await expect(page.getByText("Ready. It runs inside Chrome.")).toBeVisible();
  await expect(step(page, "Download the on-device model").getByText("Done")).toBeVisible();
});

test("unavailable and no-interface: Not supported, with what the cloud means", async ({ page }) => {
  await page.goto("/setup?model=unavailable");
  await expect(step(page, "Check this computer").getByText("Not supported")).toBeVisible();
  await expect(page.getByText("This computer cannot run the on-device model. Sidebar can read an article in the cloud instead, and asks you every time.")).toBeVisible();
  await page.goto("/setup?model=no-interface");
  await expect(page.getByText(/^Sidebar needs Google Chrome\./)).toBeVisible();
});

test("a failed download says so and Try again starts it again", async ({ page }) => {
  await page.goto("/setup?model=fails");
  await page.getByRole("button", { name: "Get the on-device model" }).click();
  await expect(page.getByText("The download did not finish. Check your connection and free disk space, then try again.")).toBeVisible();
  await step(page, "Download the on-device model").getByRole("button", { name: "Try again" }).click();
  await expect(page.getByText(/Downloading/)).toBeVisible();
});

test("Use cloud only instead is Skipped, with the line that says it will ask each time", async ({ page }) => {
  await page.goto("/setup?model=downloadable");
  await page.getByRole("button", { name: "Use cloud only instead" }).click();
  await expect(step(page, "Download the on-device model").getByText("Skipped")).toBeVisible();
  await expect(page.getByText("Sidebar will ask you before each article is read in the cloud.")).toBeVisible();
});

test("step 4 keeps a sentence and Wisconsin on this device, and sends nothing", async ({ page }) => {
  await page.goto("/setup");
  const input = page.getByLabel(/A sentence about you/);
  await expect(input).toBeEnabled();
  const requests: string[] = [];
  page.on("request", (r) => requests.push(r.url()));
  await input.fill("I rent and have two kids in public school.");
  await input.blur();
  await page.getByRole("radiogroup", { name: "How you will use Sidebar" }).getByRole("radio", { name: "Citizen" }).click();
  await expect.poll(() => page.evaluate(() => localStorage.getItem("personalContext"))).toBe('"I rent and have two kids in public school."');
  expect(await page.evaluate(() => localStorage.getItem("location"))).toContain('"state":"WI"');
  expect(requests).toEqual([]);
});

test("no horizontal overflow, and the three cards stack on a phone", async ({ page }, info) => {
  await page.goto("/setup");
  await expect(page.getByText("It reads on your device")).toBeVisible();
  const { scrollWidth, innerWidth } = await page.evaluate(() => ({ scrollWidth: document.documentElement.scrollWidth, innerWidth: window.innerWidth }));
  expect(scrollWidth).toBeLessThanOrEqual(innerWidth);
  if (info.project.name === "phone") {
    const tops: number[] = [];
    for (const title of ["It reads on your device", "It looks up public records", "It asks before using the cloud"]) tops.push((await page.getByText(title).boundingBox())!.y);
    expect(new Set(tops.map(Math.round)).size).toBe(3);
  }
});

test("keyboard order: Skip setup, the install steps, the step buttons, the toggle group, State, the sentence, Go to my docket", async ({ page }) => {
  await page.goto("/setup?model=downloadable");
  await expect(page.getByRole("button", { name: "Get the on-device model" })).toBeVisible();
  await page.getByRole("link", { name: "Skip setup" }).focus();
  const seen: string[] = ["Skip setup"];
  for (let i = 0; i < 25 && !seen.at(-1)!.includes("Go to my docket"); i++) {
    await page.keyboard.press("Tab");
    seen.push(await page.evaluate(() => (document.activeElement?.getAttribute("aria-label") ?? document.activeElement?.textContent ?? "").trim()));
  }
  const order = ["Skip setup", "Download Sidebar for Chrome", "Build it from the code", "Get the on-device model", "Use cloud only instead", "How to add the extension", "Citizen", "Wisconsin", "Go to my docket"];
  let from = 0;
  for (const name of order) {
    const at = seen.findIndex((s, n) => n >= from && s.includes(name));
    expect(at, `${name} in ${JSON.stringify(seen)}`).toBeGreaterThanOrEqual(from);
    from = at;
  }
});
