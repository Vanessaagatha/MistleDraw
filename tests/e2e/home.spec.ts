import { expect, test } from "@playwright/test";

test("doodle booth draws itself and 'enter' opens the booth", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("img", { name: "A hand-drawn Christmas photobooth" })).toBeVisible();
  await expect(page.getByTestId("enter-booth")).toBeVisible({ timeout: 6000 });
  await page.getByTestId("enter-booth").click();
  await expect(page).toHaveURL(/#\/booth$/);
  await expect(page.getByRole("heading", { name: /Strike a Pose/ })).toBeVisible();
});

test("info sheet opens from the footer and closes with Escape", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "How it works" }).click();
  await expect(page.getByTestId("info-sheet")).toBeVisible();
  await page.getByRole("tab", { name: "Privacy" }).click();
  await expect(page.getByTestId("info-sheet")).toContainText("Your camera stays on your device");
  await page.keyboard.press("Escape");
  await expect(page.getByTestId("info-sheet")).toBeHidden();
});
