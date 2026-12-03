import { expect, type Page } from "@playwright/test";

/** Waits until MediaPipe reports a tracked hand. */
export async function waitTracking(page: Page, timeout = 90_000) {
  await expect(page.getByTestId("tracking-status")).toContainText("Tracking", { timeout });
}

/** Number of finished strokes on the canvas (exposed by the Stage for tests). */
export function strokeCount(page: Page) {
  return page.evaluate(() => Number(document.querySelector<HTMLElement>("[data-testid=drawing-canvas]")?.dataset.strokes || 0));
}

export async function waitStrokes(page: Page, atLeast: number, timeout = 40_000) {
  await expect.poll(() => strokeCount(page), { timeout }).toBeGreaterThanOrEqual(atLeast);
}

/** Records every camera stream the page opens so tests can verify they are stopped. */
export const recordStreams = () => {
  const w = window as unknown as { __streams: MediaStream[] };
  w.__streams = [];
  const orig = navigator.mediaDevices?.getUserMedia?.bind(navigator.mediaDevices);
  if (orig) {
    navigator.mediaDevices.getUserMedia = async (c) => {
      const s = await orig(c);
      w.__streams.push(s);
      return s;
    };
  }
};

export function liveTracks(page: Page) {
  return page.evaluate(
    () => (window as unknown as { __streams: MediaStream[] }).__streams.flatMap((s) => s.getTracks()).filter((t) => t.readyState !== "ended").length,
  );
}

export function cursorX(page: Page) {
  return page.evaluate(() => {
    const c = document.querySelector<HTMLElement>("[data-testid=drawing-canvas]")?.dataset.cursor;
    return c ? Number(c.split(",")[0]) : null;
  });
}

export function videoTime(page: Page) {
  return page.evaluate(() => document.querySelector<HTMLVideoElement>("[data-testid=camera-video]")!.currentTime);
}

export async function openBooth(page: Page) {
  await page.goto("/#/booth");
  await waitTracking(page);
}
