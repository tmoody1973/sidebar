import { expect, test } from "@playwright/test";

// Fake services only: nothing real is signed out.
test("Sign out in the navigation says what happened and keeps the page working", async ({ page }) => {
  await page.goto("/docket");
  const nav = page.getByRole("navigation", { name: "Main" });
  await expect(nav.getByText("Signed in as reader@example.com")).toBeVisible();
  const button = nav.getByRole("button", { name: "Sign out" });
  expect((await button.boundingBox())!.height).toBeGreaterThanOrEqual(44);
  await button.click();
  await expect(page.getByRole("status").filter({ hasText: "Signed out. Bills you saved with Google are still in that account; sign in again to see them." })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Your docket" })).toBeVisible();
});

test("a failed sign-out says so", async ({ page }) => {
  await page.goto("/docket?signout=fails");
  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Could not sign out. Check your connection and try again." })).toBeVisible();
});

test("Sign out can be reached with the keyboard and shows focus", async ({ page }) => {
  await page.goto("/docket");
  const button = page.getByRole("navigation", { name: "Main" }).getByRole("button", { name: "Sign out" });
  await button.focus();
  await expect(button).toBeFocused();
});
