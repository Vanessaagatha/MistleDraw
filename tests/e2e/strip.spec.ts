import { expect, test, type Page } from "@playwright/test";
import { statSync } from "node:fs";
import { openBooth, waitTracking } from "./helpers";

const stripSize = (page: Page) =>
  page.getByTestId("strip-image").evaluate(
    (img: HTMLImageElement) =>
      new Promise<[number, number]>((r) => (img.complete && img.naturalWidth ? r([img.naturalWidth, img.naturalHeight]) : (img.onload = () => r([img.naturalWidth, img.naturalHeight])))),
  );

test("3-shot strip prints, and the choice is remembered", async ({ page }) => {
  await openBooth(page);
  await page.getByRole("radio", { name: "Off" }).click();
  await page.getByRole("radio", { name: "3 photos" }).click();
  await expect(page.getByTestId("shot-tiles").locator("li")).toHaveCount(3);
  await page.getByTestId("shutter").click();
  await expect(page.getByTestId("strip-image")).toBeVisible({ timeout: 40_000 });
  await expect(page.getByTestId("shot-tiles").locator("img")).toHaveCount(3);
  expect(await stripSize(page)).toEqual([900, 2134]);
  await expect(page.getByTestId("printout")).toContainText("Three frames");
  await page.getByRole("button", { name: "Back to the booth" }).click();
  await page.reload();
  await expect(page.getByRole("radio", { name: "3 photos" })).toHaveAttribute("aria-checked", "true", { timeout: 30_000 });
});

test("4-shot strip: print, download, take another, stop mid-way, preview on home", async ({ page }, info) => {
  await openBooth(page);
  await page.getByRole("radio", { name: "Off" }).click();
  await page.getByRole("radio", { name: "4 photos" }).click();
  await page.getByTestId("shutter").click();
  await expect(page.getByTestId("strip-image")).toBeVisible({ timeout: 40_000 });
  await expect(page.getByTestId("shot-tiles").locator("img")).toHaveCount(4);
  expect(await stripSize(page)).toEqual([900, 2762]);

  await page.waitForTimeout(2500);
  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "Download strip" }).click();
  const d = await download;
  expect(d.suggestedFilename()).toMatch(/^mistledraw-strip-\d{12}\.jpg$/);
  const file = info.outputPath("strip.jpg");
  await d.saveAs(file);
  expect(statSync(file).size).toBeGreaterThan(100_000);

  // Nothing is kept unless saved: the home window still shows the placeholder strips.
  await page.getByRole("button", { name: "Take another" }).click();
  await expect(page.getByTestId("printout")).toBeHidden({ timeout: 4000 });
  await page.getByRole("button", { name: "Stop the photo session" }).click();
  await expect(page.getByTestId("shot-tiles").locator("img")).toHaveCount(0);
  await page.getByRole("button", { name: "Back to home" }).click();
  await expect(page.locator("svg text", { hasText: "featured strips" })).toBeVisible({ timeout: 8000 });
  expect(await page.evaluate(() => localStorage.getItem("mistledraw:strips"))).toBeNull();

  // A saved strip shows up in the home booth window.
  await page.getByTestId("enter-booth").click();
  await waitTracking(page);
  await page.getByRole("radio", { name: "Off" }).click();
  await page.getByTestId("shutter").click();
  await expect(page.getByTestId("strip-image")).toBeVisible({ timeout: 40_000 });
  await page.getByRole("button", { name: "Save to album" }).click();
  await expect(page.getByTestId("saved-note")).toContainText("My Christmas Memories");
  await page.getByRole("button", { name: "Back to the booth" }).click();
  await page.getByRole("button", { name: "Back to home" }).click();
  await expect(page.locator("svg text", { hasText: "your strips" })).toBeVisible({ timeout: 8000 });
  expect(await page.locator("svg image").count()).toBeGreaterThanOrEqual(1);
});
