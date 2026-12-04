import { expect, test } from "@playwright/test";
import { openBooth, strokeCount, waitStrokes, waitTracking } from "./helpers";

test("air drawing can be switched off (plain photos), drawings cleared, and the choice is remembered", async ({ page }) => {
  await openBooth(page);
  await waitStrokes(page, 1);

  const toggle = page.getByTestId("draw-toggle").filter({ visible: true });
  await toggle.click();
  await expect(toggle).toHaveAttribute("aria-checked", "false");
  await expect(page.getByTestId("tracking-status")).toContainText("Drawing off");
  await expect(page.getByRole("radiogroup", { name: "Ink color" })).toHaveCount(0);

  // The finger no longer draws: the count stays put while the hand keeps pointing.
  await page.waitForTimeout(500);
  const n = await strokeCount(page);
  await page.waitForTimeout(4000);
  expect(await strokeCount(page)).toBe(n);

  // Existing drawings can still be deleted.
  await page.getByRole("button", { name: "Clear the drawing" }).click();
  await page.getByRole("button", { name: "Clear drawing" }).click();
  await expect.poll(() => strokeCount(page)).toBe(0);

  // Photos still work without drawing.
  await expect(page.getByTestId("shutter")).toBeEnabled();

  // Remembered after a reload; switching back on resumes tracking.
  await page.reload();
  await expect(page.getByTestId("tracking-status")).toContainText("Drawing off", { timeout: 30_000 });
  await page.getByTestId("draw-toggle").filter({ visible: true }).click();
  await waitTracking(page);
  await waitStrokes(page, 1);
});
