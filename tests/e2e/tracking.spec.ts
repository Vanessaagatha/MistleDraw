import { expect, test } from "@playwright/test";
import { fakeCamera } from "../../playwright.config";
import { cursorX, openBooth, videoTime } from "./helpers";

// A pointing hand that sweeps right (0–3 s) and back (3–6 s).
test.use({ launchOptions: { args: fakeCamera("hand.y4m") } });
// The sweep direction is read against <video>.currentTime, which can drift from the fake
// camera's own loop when the machine is busy. Allow a retry for that timing, not for the app.
test.describe.configure({ retries: 2 });

async function sweep(page: import("@playwright/test").Page) {
  const samples: { t: number; x: number }[] = [];
  for (let i = 0; i < 45; i++) {
    const x = await cursorX(page);
    if (x !== null) samples.push({ t: (await videoTime(page)) % 6, x });
    await page.waitForTimeout(140);
  }
  return samples;
}

test("real webcam + MediaPipe: cursor follows the fingertip, mirrored", async ({ page }) => {
  await openBooth(page);
  await expect(page.getByTestId("tracking-status")).toContainText("Pointing", { timeout: 20_000 });
  const s = await sweep(page);
  expect(s.length).toBeGreaterThan(30);
  const xs = s.map((p) => p.x);
  expect(Math.max(...xs) - Math.min(...xs)).toBeGreaterThan(150);
  // Hand moves RIGHT in the camera during 0.6–2.4 s → mirrored cursor moves LEFT.
  const first = s.filter((p) => p.t > 0.6 && p.t < 2.4);
  expect(first.length).toBeGreaterThanOrEqual(3);
  expect(first.at(-1)!.x).toBeLessThan(first[0].x);
});

test("mirror off flips the direction; settings show live stats", async ({ page }) => {
  await openBooth(page);
  await page.getByRole("button", { name: "Mirror on" }).click();
  const s = await sweep(page);
  const first = s.filter((p) => p.t > 0.6 && p.t < 2.4);
  expect(first.length).toBeGreaterThanOrEqual(3);
  expect(first.at(-1)!.x).toBeGreaterThan(first[0].x);

  await page.getByRole("button", { name: "Settings" }).click();
  const dialog = page.getByRole("dialog", { name: "Studio settings" });
  await expect(dialog).toContainText(/[1-9]\d* fps/, { timeout: 5000 });
  await expect(dialog).toContainText(/GPU|CPU/);
});
