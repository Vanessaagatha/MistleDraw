import { expect, test } from "@playwright/test";
import { waitTracking } from "./helpers";

test.use({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true });

const noSideScroll = () => document.documentElement.scrollWidth <= window.innerWidth;

test("phone: home and booth fit the screen", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByTestId("enter-booth")).toBeVisible({ timeout: 6000 });
  expect(await page.evaluate(noSideScroll)).toBe(true);
  await page.goto("/#/booth");
  await waitTracking(page);
  expect(await page.evaluate(noSideScroll)).toBe(true);
  await expect(page.getByTestId("shutter")).toBeVisible();
  await expect(page.getByRole("radiogroup", { name: "Ink color" })).toBeVisible();
});
