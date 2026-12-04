import { expect, test, type Page } from "@playwright/test";
import { statSync } from "node:fs";
import { openBooth } from "./helpers";

const shelfCard = (page: Page, name: string) => page.getByTestId("album-shelf").getByRole("button", { name: new RegExp(`^${name}, `) });

test("save a strip to a new album, then caption, cover, download, rename, move and delete", async ({ page }, info) => {
  // 1. Shoot a 3-frame strip and save it into a new album straight from the print-out.
  await openBooth(page);
  await page.getByRole("radio", { name: "Off" }).click();
  await page.getByRole("radio", { name: "3 photos" }).click();
  await page.getByTestId("shutter").click();
  await expect(page.getByTestId("strip-image")).toBeVisible({ timeout: 40_000 });
  await expect(page.getByRole("combobox", { name: "Album" })).toHaveValue(/.+/);
  await page.getByRole("combobox", { name: "Album" }).selectOption({ label: "+ New album…" });
  await page.getByRole("textbox", { name: "New album name" }).fill("Ski trip");
  await page.getByRole("button", { name: "Save to album" }).click();
  await expect(page.getByTestId("saved-note")).toContainText("Saved in “Ski trip”");

  // 2. Open it: the full-size strip is stored on the device.
  await page.getByRole("button", { name: "Open album" }).click();
  await expect(page).toHaveURL(/#\/album\?a=/);
  await expect(page.getByRole("heading", { name: "Ski trip" })).toBeVisible();
  await expect(page.getByTestId("album-photos").getByRole("button")).toHaveCount(1);
  await page.getByTestId("album-photos").getByRole("button").click();
  const viewer = page.getByTestId("photo-viewer");
  await expect(viewer.getByTestId("viewer-image")).toBeVisible();
  expect(await viewer.getByTestId("viewer-image").evaluate((i: HTMLImageElement) => [i.naturalWidth, i.naturalHeight])).toEqual([900, 2134]);

  // Caption, cover, download.
  await viewer.getByRole("textbox", { name: "Caption" }).fill("First snow ❄");
  await viewer.getByRole("button", { name: "Save caption" }).click();
  await expect(viewer.getByRole("status")).toHaveText("Caption saved.");
  await viewer.getByRole("button", { name: "Set as cover" }).click();
  await expect(viewer.getByRole("button", { name: "Album cover" })).toBeDisabled();
  const download = page.waitForEvent("download");
  await viewer.getByRole("button", { name: "Download" }).click();
  const d = await download;
  expect(d.suggestedFilename()).toMatch(/^mistledraw-ski-trip-\d{12}\.jpg$/);
  await d.saveAs(info.outputPath("saved.jpg"));
  expect(statSync(info.outputPath("saved.jpg")).size).toBeGreaterThan(80_000);
  await page.keyboard.press("Escape");

  // 3. Survives a reload.
  await page.reload();
  await expect(page.getByTestId("album-photos").getByText("First snow ❄")).toBeVisible();
  await expect(page.getByText("cover ★")).toBeVisible();

  // 4. Rename (with validation).
  await page.getByRole("button", { name: "Rename" }).click();
  const nameBox = page.getByTestId("name-dialog").getByRole("textbox", { name: "Album name" });
  await nameBox.fill("   ");
  await page.getByRole("button", { name: "Save name" }).click();
  await expect(page.getByTestId("name-dialog").getByRole("alert")).toHaveText("Give the album a name.");
  await nameBox.fill("Winter 2026");
  await page.getByRole("button", { name: "Save name" }).click();
  await expect(page.getByRole("heading", { name: "Winter 2026" })).toBeVisible();

  // 5. Delete the album: its photo moves to the default album.
  await page.getByRole("button", { name: "Delete album" }).click();
  await expect(page.getByTestId("delete-album")).toContainText("Its 1 photo moves to “My Christmas Memories”.");
  await page.getByTestId("delete-album").getByRole("button", { name: "Delete album" }).click();
  await expect(page.getByRole("heading", { name: "Your albums" })).toBeVisible();
  await expect(shelfCard(page, "Winter 2026")).toHaveCount(0);
  await expect(shelfCard(page, "My Christmas Memories")).toHaveAccessibleName("My Christmas Memories, 1 photo");

  // 6. A new album from the shelf, and move the photo into it.
  await page.getByRole("button", { name: "New album" }).click();
  await page.getByTestId("name-dialog").getByRole("textbox", { name: "Album name" }).fill("Family");
  await page.getByRole("button", { name: "Create album" }).click();
  await expect(page.getByRole("heading", { name: "Family" })).toBeVisible();
  await expect(page.getByTestId("album-empty")).toBeVisible();
  await page.getByRole("button", { name: "All albums" }).click();
  await shelfCard(page, "My Christmas Memories").click();
  await page.getByTestId("album-photos").getByRole("button").click();
  await page.getByTestId("photo-viewer").getByRole("combobox", { name: "Move to album" }).selectOption({ label: "Family" });
  await expect(page.getByTestId("photo-viewer")).toBeHidden();
  await expect(page.getByTestId("album-empty")).toBeVisible();
  await page.getByRole("button", { name: "All albums" }).click();
  await expect(shelfCard(page, "Family")).toHaveAccessibleName("Family, 1 photo");

  // 7. Delete an album together with its photos.
  await shelfCard(page, "Family").click();
  await page.getByRole("button", { name: "Delete album" }).click();
  await page.getByRole("checkbox", { name: "Also delete the photos" }).check();
  await expect(page.getByTestId("delete-album")).toContainText("will be deleted from this device too");
  await page.getByTestId("delete-album").getByRole("button", { name: "Delete album" }).click();
  await expect(shelfCard(page, "My Christmas Memories")).toHaveAccessibleName("My Christmas Memories, 0 photos");
  await page.reload();
  await expect(shelfCard(page, "Family")).toHaveCount(0);
  await expect(shelfCard(page, "My Christmas Memories")).toHaveAccessibleName("My Christmas Memories, 0 photos");
});

test("delete a photo; the default album can't be deleted; nothing is left behind", async ({ page }) => {
  await openBooth(page);
  await page.getByRole("radio", { name: "Off" }).click();
  await page.getByRole("radio", { name: "3 photos" }).click();
  await page.getByTestId("shutter").click();
  await expect(page.getByTestId("strip-image")).toBeVisible({ timeout: 40_000 });
  await page.getByRole("button", { name: "Save to album" }).click();
  await expect(page.getByTestId("saved-note")).toContainText("Saved in “My Christmas Memories”");
  await page.getByRole("button", { name: "Open album" }).click();
  await expect(page.getByTestId("album-photos").getByRole("button")).toHaveCount(1);
  await expect(page.getByRole("button", { name: "Delete album" })).toHaveCount(0); // the default album
  expect(await countPhotos(page)).toBe(1);

  await page.getByTestId("album-photos").getByRole("button").click();
  await page.getByRole("button", { name: "Delete photo" }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Delete photo" }).click();
  await expect(page.getByTestId("album-empty")).toBeVisible();
  expect(await countPhotos(page)).toBe(0); // metadata and the full-size file are both gone
});

/** Photos in IndexedDB; fails if a photo and its full-size file ever get out of step. */
function countPhotos(page: Page) {
  return page.evaluate(
    () =>
      new Promise<number>((resolve, reject) => {
        const req = indexedDB.open("mistledraw");
        req.onsuccess = () => {
          const t = req.result.transaction(["photos", "files"], "readonly");
          const a = t.objectStore("photos").count();
          const b = t.objectStore("files").count();
          t.oncomplete = () => {
            req.result.close();
            if (a.result !== b.result) reject(new Error(`photos ${a.result} vs files ${b.result}`));
            else resolve(a.result);
          };
        };
        req.onerror = () => reject(req.error);
      }),
  );
}
