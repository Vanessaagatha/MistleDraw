import { expect, test, type Page } from "@playwright/test";
import { openBooth } from "./helpers";
import { SupabaseMock } from "./supabase-mock";

// Phase 5: a guest's device photos, offered to the account after signing in.

async function signIn(page: Page, email: string, password: string) {
  await page.goto("/#/account");
  await page.getByLabel("Email", { exact: true }).fill(email);
  await page.getByLabel("Password").fill(password);
  await page.getByRole("main").getByRole("button", { name: "Sign in", exact: true }).click();
}

/** Copies the newest device photo as a second, different photo in the default album (saves shooting twice). */
function seedSecondPhoto(page: Page) {
  return page.evaluate(
    () =>
      new Promise<void>((resolve, reject) => {
        const req = indexedDB.open("mistledraw");
        req.onerror = () => reject(req.error);
        req.onsuccess = () => {
          const db = req.result;
          const t = db.transaction(["albums", "photos", "files"], "readwrite");
          const albums = t.objectStore("albums").getAll();
          const photos = t.objectStore("photos").getAll();
          photos.onsuccess = () => {
            const def = (albums.result as { id: string; isDefault: boolean }[]).find((a) => a.isDefault)!;
            const p = (photos.result as { id: string; createdAt: number }[])[0];
            const files = t.objectStore("files").get(p.id);
            files.onsuccess = () => {
              const id = crypto.randomUUID();
              t.objectStore("photos").add({ ...p, id, albumId: def.id, caption: "Cocoa", contentHash: "c".repeat(64), createdAt: p.createdAt - 1000 });
              t.objectStore("files").add({ id, blob: files.result.blob });
            };
          };
          t.oncomplete = () => resolve();
          t.onerror = () => reject(t.error);
        };
      }),
  );
}

function devicePhotoCount(page: Page) {
  return page.evaluate(
    () =>
      new Promise<number>((resolve) => {
        const req = indexedDB.open("mistledraw");
        req.onsuccess = () => {
          const c = req.result.transaction("photos").objectStore("photos").count();
          c.onsuccess = () => resolve(c.result);
        };
      }),
  );
}

test("after signing in, choose device photos to import; progress, retry, no duplicates, device copies kept", async ({ page, context }) => {
  const sb = new SupabaseMock();
  const me = sb.addUser({ email: "gatha@example.test", password: "candy-cane-42" });
  await sb.install(context);

  // 1. As a guest: one strip in "Ski trip", one in the default album.
  await openBooth(page);
  await page.getByRole("radio", { name: "Off" }).click();
  await page.getByRole("radio", { name: "3 photos" }).click();
  await page.getByTestId("shutter").click();
  await expect(page.getByTestId("strip-image")).toBeVisible({ timeout: 40_000 });
  await expect(page.getByText("Saved only on this device. Nothing is uploaded.")).toBeVisible();
  await page.getByRole("combobox", { name: "Album" }).selectOption({ label: "+ New album…" });
  await page.getByRole("textbox", { name: "New album name" }).fill("Ski trip");
  await page.getByRole("button", { name: "Save to album" }).click();
  await expect(page.getByTestId("saved-note")).toBeVisible();
  await seedSecondPhoto(page);

  // 2. Sign in: the prompt offers both, nothing is uploaded yet.
  await signIn(page, me.email, me.password);
  const prompt = page.getByTestId("import-prompt");
  await expect(prompt.getByRole("heading", { name: "Your Christmas memories are waiting!" })).toBeVisible();
  await expect(prompt).toContainText("2 photos on this device aren't in your account yet");
  await expect(prompt.getByTestId("import-count")).toHaveText("2 of 2 photos selected");
  expect(sb.uploads).toBe(0);

  // Pick just one; the first upload fails half-way, Try again finishes it.
  await prompt.getByRole("button", { name: "Select none" }).click();
  await expect(prompt.getByRole("button", { name: "Import 0 photos" })).toBeDisabled();
  await prompt.getByRole("checkbox", { name: "Cocoa in My Christmas Memories" }).check({ force: true });
  sb.failUploads = 1;
  await prompt.getByRole("button", { name: "Import 1 photo" }).click();
  await expect(prompt.getByTestId("import-result")).toContainText("1 photo didn't import");
  await expect(prompt.getByTestId("import-count")).toHaveText("1 of 2 photos selected"); // the failed one stays selected
  await prompt.getByRole("button", { name: "Try again" }).click();
  await expect(prompt.getByTestId("import-result")).toContainText("Imported 1 photo");
  await expect(prompt.getByTestId("import-count")).toHaveText("0 of 1 photo selected");
  expect(sb.photos).toHaveLength(1);
  expect(sb.photos[0]).toMatchObject({ caption: "Cocoa", file_ready: true });
  expect(sb.albums.find((a) => a.id === sb.photos[0].album_id)?.is_default).toBe(true);
  await prompt.getByRole("button", { name: "Done" }).click();
  await expect(prompt).toBeHidden();

  // 3. It doesn't nag: a reload doesn't open it again.
  await page.reload();
  await expect(page.getByTestId("profile")).toBeVisible();
  await page.waitForTimeout(800);
  await expect(prompt).toBeHidden();

  // 4. From the profile: only the photo that isn't in the account yet is offered.
  await page.getByRole("button", { name: "Move photos from this device" }).click();
  await expect(prompt.getByTestId("import-count")).toHaveText("1 of 1 photo selected");
  await expect(prompt.getByRole("checkbox", { name: /in Ski trip$/ })).toBeChecked();
  await prompt.getByRole("button", { name: "Import 1 photo" }).click();
  await expect(prompt.getByTestId("import-result")).toContainText("Imported 1 photo");
  await expect(prompt.getByTestId("import-nothing")).toBeVisible();
  expect(sb.photos).toHaveLength(2);
  expect(sb.albums.find((a) => a.id === sb.photos[1].album_id)?.name).toBe("Ski trip");

  // 5. Both are in the account; the device still has both copies.
  await prompt.getByRole("button", { name: "Open my account albums" }).click();
  await expect(page).toHaveURL(/in=account/);
  await expect(page.getByTestId("cloud-usage")).toHaveText("2 of 100 photos backed up");
  expect(await devicePhotoCount(page)).toBe(2);

  // Opening it again: nothing left to import (no duplicates).
  await page.getByRole("button", { name: "Move photos from this device" }).click();
  await expect(prompt.getByTestId("import-nothing")).toBeVisible();
  expect(sb.photos).toHaveLength(2);
});

test("a different account on the same device gets its own offer; 'Not now' is remembered", async ({ page, context }) => {
  const sb = new SupabaseMock();
  const a = sb.addUser({ email: "a@example.test", password: "pw-aaaaaaaa" });
  const b = sb.addUser({ email: "b@example.test", password: "pw-bbbbbbbb" });
  await sb.install(context);
  await page.goto("/#/album");
  // A saved device photo, without the camera: seed the default album directly.
  await expect(page.getByTestId("album-shelf")).toBeVisible();
  await page.evaluate(
    () =>
      new Promise<void>((resolve) => {
        const req = indexedDB.open("mistledraw");
        req.onsuccess = () => {
          const t = req.result.transaction(["albums", "photos", "files"], "readwrite");
          const all = t.objectStore("albums").getAll();
          all.onsuccess = () => {
            const def = (all.result as { id: string; isDefault: boolean }[]).find((x) => x.isDefault)!;
            const bytes = Uint8Array.from(atob("/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAgGBgcGBQgHBwcJCQgKDBQNDAsLDBkSEw8UHRofHh0aHBwgJC4nICIsIxwcKDcpLDAxNDQ0Hyc5PTgyPC4zNDL/wAALCAABAAEBAREA/8QAFAABAAAAAAAAAAAAAAAAAAAACf/EABQQAQAAAAAAAAAAAAAAAAAAAAD/2gAIAQEAAD8AVN//2Q=="), (c) => c.charCodeAt(0));
            const blob = new Blob([bytes], { type: "image/jpeg" });
            const id = crypto.randomUUID();
            t.objectStore("photos").add({ id, albumId: def.id, createdAt: Date.now(), caption: "Tree", style: "original", shots: 3, width: 1, height: 1, bytes: blob.size, contentHash: "a".repeat(64), thumb: "data:image/jpeg;base64,/9j/" });
            t.objectStore("files").add({ id, blob });
          };
          t.oncomplete = () => resolve();
        };
      }),
  );

  await signIn(page, a.email, a.password);
  const prompt = page.getByTestId("import-prompt");
  await expect(prompt).toContainText("1 photo on this device isn't in your account yet");
  await prompt.getByRole("button", { name: "Not now" }).click();
  await expect(prompt).toBeHidden();
  await page.goto("/#/album");
  await page.waitForTimeout(800);
  await expect(prompt).toBeHidden();
  expect(sb.uploads).toBe(0);

  await page.goto("/#/account");
  await page.getByRole("button", { name: "Sign out" }).click();
  await signIn(page, b.email, b.password);
  await expect(prompt).toContainText("1 photo on this device isn't in your account yet");
  await prompt.getByRole("button", { name: "Import 1 photo" }).click();
  await expect(prompt.getByTestId("import-result")).toContainText("Imported 1 photo");
  expect(sb.photos.map((p) => p.owner_id)).toEqual([b.id]);
});
