import { expect, test, type Page } from "@playwright/test";
import { statSync } from "node:fs";
import { openBooth } from "./helpers";
import { SupabaseMock } from "./supabase-mock";

// Albums in the account (Phase 4), against the stand-in Supabase. The database's own rules
// (RLS, storage policies, 100-photo limit) are tested on Postgres in supabase/tests.

const shelfCard = (page: Page, name: string) => page.getByTestId("album-shelf").getByRole("button", { name: new RegExp(`^${name}, `) });

async function signIn(page: Page, email: string, password: string) {
  await page.goto("/#/account");
  await page.getByLabel("Email", { exact: true }).fill(email);
  await page.getByLabel("Password").fill(password);
  await page.getByRole("main").getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page.getByTestId("profile")).toBeVisible();
}

test("back up from the print-out and from an album, use the account album, retry and limit", async ({ page, context }, info) => {
  const sb = new SupabaseMock();
  const me = sb.addUser({ email: "gatha@example.test", password: "candy-cane-42" });
  const other = sb.addUser({ email: "someone@example.test", password: "other-pass-1" });
  // Someone else's album: must never show up.
  sb.albums.push({ id: crypto.randomUUID(), owner_id: other.id, name: "Not yours", is_default: false, cover_photo_id: null, created_at: "2026-01-01T00:00:00Z", updated_at: "2026-01-01T00:00:00Z" });
  await sb.install(context);

  // Signed out, "In my account" asks to sign in; nothing is uploaded.
  await page.goto("/#/album?in=account");
  await expect(page.getByTestId("account-signed-out")).toBeVisible();

  await signIn(page, me.email, me.password);

  // 1. Shoot a strip; nothing leaves the device until "Also back up" is ticked and Save is pressed.
  await openBooth(page);
  await page.getByRole("radio", { name: "Off" }).click();
  await page.getByRole("radio", { name: "3 photos" }).click();
  await page.getByTestId("shutter").click();
  await expect(page.getByTestId("strip-image")).toBeVisible({ timeout: 40_000 });
  expect(sb.uploads).toBe(0);
  await page.getByRole("checkbox", { name: "Also back up to my account" }).check();
  await page.getByRole("button", { name: "Save to album" }).click();
  await expect(page.getByTestId("saved-note")).toContainText("Saved in “My Christmas Memories”");
  await expect(page.getByTestId("strip-backed-up")).toBeVisible();
  expect(sb.photos).toHaveLength(1);
  expect(sb.photos[0]).toMatchObject({ owner_id: me.id, file_ready: true, shots: 3 });
  expect(sb.files.get(String(sb.photos[0].storage_path))!.length).toBe(sb.photos[0].bytes);

  // 2. The device album shows it's backed up.
  await page.getByRole("button", { name: "Open album" }).click();
  await expect(page.getByTestId("backed-up")).toBeVisible();
  await expect(page.getByTestId("all-backed-up")).toBeVisible();

  // 3. In my account: same album, full-size photo from the private bucket, caption, download.
  await page.getByRole("button", { name: "Open in my account" }).click();
  await expect(page).toHaveURL(/in=account/);
  await expect(page.getByRole("heading", { name: "In your account" })).toBeVisible();
  await expect(page.getByTestId("cloud-usage")).toHaveText("1 of 100 photos backed up");
  await expect(shelfCard(page, "Not yours")).toHaveCount(0);
  await shelfCard(page, "My Christmas Memories").click();
  await expect(page.getByText("1 photo · in your account")).toBeVisible();
  await page.getByTestId("album-photos").getByRole("button").click();
  const viewer = page.getByTestId("photo-viewer");
  await expect(viewer.getByTestId("viewer-image")).toBeVisible();
  expect(await viewer.getByTestId("viewer-image").evaluate((i: HTMLImageElement) => [i.naturalWidth, i.naturalHeight])).toEqual([900, 2134]);
  await viewer.getByRole("textbox", { name: "Caption" }).fill("Backed up ✦");
  await viewer.getByRole("button", { name: "Save caption" }).click();
  await expect(viewer.getByRole("status")).toHaveText("Caption saved.");
  expect(sb.photos[0].caption).toBe("Backed up ✦");
  const download = page.waitForEvent("download");
  await viewer.getByRole("button", { name: "Download" }).click();
  await (await download).saveAs(info.outputPath("cloud.jpg"));
  expect(statSync(info.outputPath("cloud.jpg")).size).toBe(sb.photos[0].bytes);

  // 4. Delete it from the account: row and file go, the device copy stays.
  await viewer.getByRole("button", { name: "Delete photo" }).click();
  await expect(viewer.getByRole("alertdialog")).toContainText("Copies saved on your devices stay");
  await viewer.getByRole("alertdialog").getByRole("button", { name: "Delete photo" }).click();
  await expect(page.getByTestId("album-empty")).toBeVisible();
  expect(sb.photos).toHaveLength(0);
  expect(sb.files.size).toBe(0);

  await page.getByRole("button", { name: "All albums" }).click();
  await page.getByRole("tab", { name: "On this device" }).click();
  await shelfCard(page, "My Christmas Memories").click();
  await expect(page.getByTestId("album-photos").getByRole("button")).toHaveCount(1);
  await expect(page.getByTestId("backed-up")).toHaveCount(0);

  // 5. Account full: a clear message, nothing uploaded.
  sb.photoLimit = 0;
  await page.getByRole("button", { name: "Back up to my account" }).click();
  await expect(page.getByTestId("backup-result")).toContainText("up to 100 photos");
  expect(sb.files.size).toBe(0);

  // 6. An upload that fails half-way: Try again finishes it (no duplicate row).
  sb.photoLimit = 100;
  sb.failUploads = 1;
  await page.getByRole("button", { name: "Try again" }).click();
  await expect(page.getByTestId("backup-result")).toContainText("didn't back up");
  expect(sb.photos).toHaveLength(1);
  expect(sb.photos[0].file_ready).toBe(false);
  await page.getByRole("button", { name: "Try again" }).click();
  await expect(page.getByTestId("backup-result")).toContainText("Backed up 1 photo");
  await expect(page.getByTestId("backed-up")).toBeVisible();
  expect(sb.photos).toHaveLength(1);
  expect(sb.photos[0].file_ready).toBe(true);

  // 7. Signing out hides the account's state from this device.
  await page.goto("/#/account");
  await page.getByRole("button", { name: "Sign out" }).click();
  await page.goto("/#/album");
  await shelfCard(page, "My Christmas Memories").click();
  await expect(page.getByTestId("album-photos").getByRole("button")).toHaveCount(1);
  await expect(page.getByTestId("backed-up")).toHaveCount(0);
  await expect(page.getByTestId("backup-panel")).toHaveCount(0);
});

test("account albums: create, rename, move, cover and delete with photos", async ({ page, context }) => {
  const sb = new SupabaseMock();
  const me = sb.addUser({ email: "raka@example.test", password: "pw-12345678" });
  await sb.install(context);
  await signIn(page, me.email, me.password);

  // Seed two backed-up photos straight into the stand-in (the upload path is covered above).
  await page.goto("/#/album?in=account");
  await expect(shelfCard(page, "My Christmas Memories")).toHaveAccessibleName("My Christmas Memories, 0 photos");
  const def = sb.albums.find((a) => a.owner_id === me.id && a.is_default)!;
  const jpeg = Buffer.from("/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAgGBgcGBQgHBwcJCQgKDBQNDAsLDBkSEw8UHRofHh0aHBwgJC4nICIsIxwcKDcpLDAxNDQ0Hyc5PTgyPC4zNDL/wAALCAABAAEBAREA/8QAFAABAAAAAAAAAAAAAAAAAAAACf/EABQQAQAAAAAAAAAAAAAAAAAAAAD/2gAIAQEAAD8AVN//2Q==", "base64");
  const thumb = `data:image/jpeg;base64,${jpeg.toString("base64")}`;
  for (const [i, caption] of ["Tree", "Cocoa"].entries()) {
    const id = crypto.randomUUID();
    sb.photos.push({
      id,
      owner_id: me.id,
      album_id: def.id,
      storage_path: `${me.id}/${id}.jpg`,
      content_hash: String(i).repeat(64),
      caption,
      style: "original",
      shots: 3,
      width: 1,
      height: 1,
      bytes: jpeg.length,
      thumb,
      taken_at: `2026-12-0${i + 1}T10:00:00Z`,
      uploaded_at: `2026-12-0${i + 1}T10:00:00Z`,
      file_ready: true,
    });
    sb.files.set(`${me.id}/${id}.jpg`, jpeg);
  }
  await page.reload();
  await expect(shelfCard(page, "My Christmas Memories")).toHaveAccessibleName("My Christmas Memories, 2 photos");

  await page.getByRole("button", { name: "New album" }).click();
  await page.getByTestId("name-dialog").getByRole("textbox", { name: "Album name" }).fill("Cousins");
  await page.getByRole("button", { name: "Create album" }).click();
  await expect(page.getByRole("heading", { name: "Cousins" })).toBeVisible();
  await page.getByRole("button", { name: "Rename" }).click();
  await page.getByTestId("name-dialog").getByRole("textbox", { name: "Album name" }).fill("Cousins 2026");
  await page.getByRole("button", { name: "Save name" }).click();
  await expect(page.getByRole("heading", { name: "Cousins 2026" })).toBeVisible();
  expect(sb.albums.find((a) => a.name === "Cousins 2026")?.owner_id).toBe(me.id);

  // Move both photos in, set a cover.
  await page.getByRole("button", { name: "All albums" }).click();
  for (const caption of ["Tree", "Cocoa"]) {
    await shelfCard(page, "My Christmas Memories").click();
    await page.getByRole("button", { name: `Open photo: ${caption}` }).click();
    await page.getByTestId("photo-viewer").getByRole("combobox", { name: "Move to album" }).selectOption({ label: "Cousins 2026" });
    await expect(page.getByTestId("photo-viewer")).toBeHidden();
    await page.getByRole("button", { name: "All albums" }).click();
  }
  await shelfCard(page, "Cousins 2026").click();
  await page.getByRole("button", { name: "Open photo: Tree" }).click();
  await page.getByTestId("photo-viewer").getByRole("button", { name: "Set as cover" }).click();
  await expect(page.getByTestId("photo-viewer").getByRole("button", { name: "Album cover" })).toBeDisabled();
  await page.keyboard.press("Escape");
  await expect(page.getByText("cover ★")).toBeVisible();

  // Delete the album with its photos: rows and files both go.
  await page.getByRole("button", { name: "Delete album" }).click();
  await page.getByRole("checkbox", { name: "Also delete the photos" }).check();
  await expect(page.getByTestId("delete-album")).toContainText("will be deleted from your account too");
  await page.getByTestId("delete-album").getByRole("button", { name: "Delete album" }).click();
  await expect(shelfCard(page, "My Christmas Memories")).toHaveAccessibleName("My Christmas Memories, 0 photos");
  await expect(shelfCard(page, "Cousins 2026")).toHaveCount(0);
  expect(sb.photos).toHaveLength(0);
  expect(sb.files.size).toBe(0);
  await expect(page.getByRole("button", { name: "Delete album" })).toHaveCount(0);
});
