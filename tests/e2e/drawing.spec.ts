import { expect, test } from "@playwright/test";
import { openBooth, strokeCount, waitStrokes } from "./helpers";

test("point draws, ✌️ lifts; undo, Ctrl+Z and clear", async ({ page }) => {
  await openBooth(page);
  await waitStrokes(page, 3); // two undos must still leave something to clear
  // Stop drawing so the counts are stable.
  await page.getByRole("button", { name: "Turn camera off" }).click();
  await page.waitForTimeout(400);
  const n = await strokeCount(page);
  await page.getByRole("button", { name: "Undo my last stroke" }).click();
  await expect.poll(() => strokeCount(page)).toBe(n - 1);
  await page.keyboard.press("Control+z");
  await expect.poll(() => strokeCount(page)).toBe(n - 2);
  await page.getByRole("button", { name: "Clear the drawing" }).click();
  await page.getByRole("button", { name: "Clear drawing" }).click();
  await expect.poll(() => strokeCount(page)).toBe(0);
});
