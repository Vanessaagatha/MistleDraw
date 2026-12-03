import { expect, test } from "@playwright/test";
import { liveTracks, openBooth, recordStreams, waitTracking } from "./helpers";

test.beforeEach(async ({ context }) => {
  await context.addInitScript(recordStreams);
});

test("camera off stops the stream; on again resumes tracking", async ({ page }) => {
  await openBooth(page);
  await page.getByRole("button", { name: "Turn camera off" }).click();
  await expect(page.getByTestId("message-off")).toBeVisible();
  await expect.poll(() => liveTracks(page)).toBe(0);
  await expect(page.getByTestId("tracking-status")).toHaveText("Camera off");
  await page.getByRole("button", { name: "Turn camera on" }).first().click();
  await waitTracking(page, 30_000);
});

test("an unplugged camera shows a message and 'Try again' recovers", async ({ page }) => {
  await openBooth(page);
  await page.evaluate(() => {
    const w = window as unknown as { __streams: MediaStream[] };
    w.__streams.at(-1)!.getVideoTracks()[0].dispatchEvent(new Event("ended"));
  });
  await expect(page.getByTestId("message-ended")).toBeVisible();
  await page.getByRole("button", { name: "Try again" }).click();
  await waitTracking(page, 30_000);
});

test("leaving the booth stops every camera track", async ({ page }) => {
  await openBooth(page);
  await page.getByRole("button", { name: "Back to home" }).click();
  await expect(page).not.toHaveURL(/booth/);
  await expect.poll(() => liveTracks(page)).toBe(0);
});
