import { expect, test } from "@playwright/test";
import { BASE_URL } from "../../playwright.config";

// A real camera prompt (no auto-accept), and no permission granted up front.
test.use({ launchOptions: { args: ["--use-fake-device-for-media-stream"] }, permissions: [] });

test("first visit explains the camera; a blocked camera shows how to allow it", async ({ page, context }) => {
  await page.goto("/#/booth");
  await expect(page.getByTestId("message-primer")).toBeVisible();
  // The same state as the user clicking "Block" on the browser's prompt.
  const cdp = await context.newCDPSession(page);
  await cdp.send("Browser.setPermission", { permission: { name: "camera" }, setting: "denied", origin: BASE_URL });
  await page.getByRole("button", { name: "Enable camera" }).click();
  await expect(page.getByTestId("message-denied")).toBeVisible({ timeout: 15_000 });
});
