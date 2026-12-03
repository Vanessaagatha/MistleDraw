import { expect, test } from "@playwright/test";

const THUMB =
  "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAACCAYAAACZgbYnAAAAEUlEQVR42mN88P//fwYGBgYADGwD/2Z8v3AAAAAASUVORK5CYII=";

test("main nav: home → album (empty) → booth, with the current page marked", async ({ page }) => {
  await page.goto("/");
  const nav = page.getByRole("navigation", { name: "Main" });
  await expect(page.getByTestId("nav-home")).toHaveAttribute("aria-current", "page");

  await page.getByTestId("nav-album").click();
  await expect(page).toHaveURL(/#\/album$/);
  await expect(page.getByRole("heading", { name: "My Christmas Memories" })).toBeVisible();
  await expect(page.getByTestId("nav-album")).toHaveAttribute("aria-current", "page");
  await expect(page.getByTestId("album-empty")).toBeVisible();

  await page.getByTestId("album-empty").getByRole("button", { name: "Enter the Booth" }).click();
  await expect(page).toHaveURL(/#\/booth$/);
  await expect(page.getByRole("heading", { name: /Strike a Pose/ })).toBeVisible();
  await expect(nav).toBeVisible(); // the booth's compact nav

  // Compact nav inside the booth: album and home
  await page.getByRole("button", { name: "My Album" }).click();
  await expect(page).toHaveURL(/#\/album$/);
  await page.getByTestId("nav-home").click();
  await expect(page).toHaveURL(/#\/$/);
});

test("album shows the strip previews kept in this browser", async ({ page }) => {
  await page.addInitScript((t) => localStorage.setItem("mistledraw:strips", JSON.stringify([t, t, t])), THUMB);
  await page.goto("/#/album");
  await expect(page.getByTestId("album-strips").getByRole("img")).toHaveCount(3);
  await expect(page.getByText("kept only in this browser")).toBeVisible();
});

test("Draw Together opens the booth with the invite panel", async ({ page }) => {
  await page.goto("/");
  await page.getByTestId("nav-together").click();
  await expect(page.getByRole("heading", { name: /Strike a Pose/ })).toBeVisible();
  await expect(page.getByRole("button", { name: "Create invite link" })).toBeVisible();
  await expect(page).toHaveURL(/#\/booth$/); // ?invite=1 is dropped after use
});

test("phone: bottom tab bar navigates without side scroll", async ({ browser }) => {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  const page = await ctx.newPage();
  await page.goto("/");
  const tab = page.getByRole("button", { name: "My Album" });
  await expect(tab).toBeVisible();
  await tab.click();
  await expect(page).toHaveURL(/#\/album$/);
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(overflow).toBeLessThanOrEqual(0);
  await ctx.close();
});
