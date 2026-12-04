import { expect, test, type Page } from "@playwright/test";
import { writeFileSync } from "node:fs";
import { openBooth } from "./helpers";

// The doodle look: made on the device, from the print-out or as a copy of a saved strip.

const size = (page: Page) =>
  page.getByTestId("strip-image").evaluate(async (i: HTMLImageElement) => {
    await i.decode();
    return [i.naturalWidth, i.naturalHeight];
  });

/** Average colour of a small square of the strip image, [r, g, b]. */
const pixel = (page: Page, x: number, y: number) =>
  page.getByTestId("strip-image").evaluate(
    (i: HTMLImageElement, [x, y]) => {
      const c = document.createElement("canvas");
      c.width = i.naturalWidth;
      c.height = i.naturalHeight;
      const ctx = c.getContext("2d")!;
      ctx.drawImage(i, 0, 0);
      const d = ctx.getImageData(x, y, 4, 4).data;
      const avg = (k: number) => Math.round((d[k] + d[k + 4] + d[k + 8] + d[k + 12]) / 4);
      return [avg(0), avg(1), avg(2)];
    },
    [x, y],
  );

test("print-out: switch to Doodle and back, save both, and make a doodle copy from the album", async ({ page }, info) => {
  const requests: string[] = [];
  page.on("request", (r) => requests.push(r.url()));
  await openBooth(page);
  await page.getByRole("radio", { name: "Off" }).click();
  await page.getByRole("radio", { name: "3 photos" }).click();
  await page.getByTestId("shutter").click();
  await expect(page.getByTestId("strip-image")).toBeVisible({ timeout: 40_000 });
  expect(await size(page)).toEqual([900, 2134]);
  const style = page.getByRole("radiogroup", { name: "Strip style" });
  await expect(style.getByRole("radio", { name: "Original" })).toHaveAttribute("aria-checked", "true");

  // Doodle: cranberry strip, taller footer with the snowman, made without any upload.
  const before = requests.length;
  await style.getByRole("radio", { name: "✎ Doodle" }).click();
  await expect.poll(() => size(page)).toEqual([900, 2194]);
  await expect(page.getByText("Drawn on this device: your photos aren't sent anywhere.")).toBeVisible();
  const [r, g, b] = await pixel(page, 4, 300);
  expect(r).toBeGreaterThan(130); // #A6464F-ish
  expect(g).toBeLessThan(110);
  expect(b).toBeLessThan(120);
  expect(requests.slice(before).filter((u) => !u.startsWith("blob:") && !u.includes("/assets/"))).toEqual([]);
  const dataUrl = await page.getByTestId("strip-image").evaluate(async (i: HTMLImageElement) => {
    const blob = await (await fetch(i.src)).blob();
    return new Promise<string>((res) => {
      const fr = new FileReader();
      fr.onload = () => res(String(fr.result));
      fr.readAsDataURL(blob);
    });
  });
  writeFileSync(info.outputPath("doodle-strip.jpg"), Buffer.from(dataUrl.split(",")[1], "base64"));

  await page.getByRole("button", { name: "Save to album" }).click();
  await expect(page.getByTestId("saved-note")).toContainText("Saved in");

  // Back to Original: a fresh save button for the other version.
  await style.getByRole("radio", { name: "Original" }).click();
  await expect.poll(() => size(page)).toEqual([900, 2134]);
  await page.getByRole("button", { name: "Save to album" }).click();
  await expect(page.getByTestId("saved-note")).toContainText("Saved in");
  expect(await page.evaluate(() => localStorage.getItem("mistledraw:strip-style"))).toBe("original");

  // In the album: the original can get a doodle copy; the doodle can't.
  await page.getByRole("button", { name: "Open album" }).click();
  const photos = page.getByTestId("album-photos").getByRole("button");
  await expect(photos).toHaveCount(2);
  await photos.first().click(); // newest = the original
  const viewer = page.getByTestId("photo-viewer");
  await expect(viewer.getByTestId("viewer-image")).toBeVisible();
  await viewer.getByRole("button", { name: "Make a doodle copy" }).click();
  await expect(viewer.getByRole("status")).toHaveText("Doodle copy added to “My Christmas Memories”.");
  await page.keyboard.press("Escape");
  await expect(photos).toHaveCount(3);
  await photos.first().click(); // the new doodle copy
  await expect(viewer.getByTestId("viewer-image")).toBeVisible();
  expect(await viewer.getByTestId("viewer-image").evaluate((i: HTMLImageElement) => [i.naturalWidth, i.naturalHeight])).toEqual([900, 2194]);
  await expect(viewer).toContainText("doodle");
  await expect(viewer.getByRole("button", { name: "Make a doodle copy" })).toHaveCount(0);
});
