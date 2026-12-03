import { expect, test } from "@playwright/test";
import { waitTracking } from "./helpers";

test("model download failure → message → Try again recovers", async ({ page }) => {
  await page.route("**/hand_landmarker.task", (r) => r.abort());
  await page.goto("/#/booth");
  await expect(page.getByTestId("message-model-error")).toBeVisible({ timeout: 30_000 });
  await page.unroute("**/hand_landmarker.task");
  await page.getByRole("button", { name: "Try again" }).click();
  await waitTracking(page);
});
