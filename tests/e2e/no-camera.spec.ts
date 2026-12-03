import { expect, test } from "@playwright/test";

// No fake camera device at all.
test.use({ launchOptions: { args: [] } });

test("no camera shows 'No camera found'", async ({ page }) => {
  await page.goto("/#/booth");
  await expect(page.getByTestId("message-notfound")).toBeVisible({ timeout: 15_000 });
});
