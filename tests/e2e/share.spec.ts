import { expect, test, type Page } from "@playwright/test";
import { createHash } from "node:crypto";
import { statSync } from "node:fs";
import { SupabaseMock } from "./supabase-mock";

// Phase 6: share an account album with a link; open it without an account; turn it off.

async function signIn(page: Page, email: string, password: string) {
  await page.goto("/#/account");
  await page.getByLabel("Email", { exact: true }).fill(email);
  await page.getByLabel("Password").fill(password);
  await page.getByRole("main").getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page.getByTestId("profile")).toBeVisible();
}

async function makeLink(page: Page, albumId: string, days = "7 days") {
  await page.goto(`/#/album?a=${albumId}&in=account`);
  await page.getByRole("button", { name: "Share" }).click();
  const dialog = page.getByTestId("share-dialog");
  await dialog.getByText(days, { exact: true }).click();
  await dialog.getByRole("button", { name: "Make a link" }).click();
  await expect(dialog.getByTestId("share-ready")).toBeVisible();
  return { dialog, link: await dialog.getByTestId("share-link").inputValue() };
}

test("share an album: doodle envelope link, opened by someone without an account, then turned off", async ({ page, context, browser }, info) => {
  const sb = new SupabaseMock();
  const me = sb.addUser({ email: "raka@example.test", password: "pw-12345678", displayName: "Raka ✦" });
  const album = sb.seedAlbum(me.id, "Ski trip", ["First snow", "Cocoa"]);
  sb.seedAlbum(me.id, "Private stuff", ["Secret"]);
  await sb.install(context);
  await signIn(page, me.email, me.password);

  // 1. Make a 7-day link. Only its hash is stored.
  const { dialog, link } = await makeLink(page, String(album.id));
  expect(link).toMatch(/\/#\/shared\?t=[A-Za-z0-9_-]{43}$/);
  const token = link.split("t=")[1];
  expect(sb.shares).toHaveLength(1);
  expect(sb.shares[0].token_hash).toBe(createHash("sha256").update(token).digest("hex"));
  expect(JSON.stringify(sb.shares)).not.toContain(token);
  const days = (Date.parse(String(sb.shares[0].expires_at)) - Date.now()) / 86_400_000;
  expect(days).toBeGreaterThan(6.9);
  expect(days).toBeLessThan(7.1);
  await expect(dialog.getByTestId("share-list")).toContainText("works until");
  await expect(dialog.getByRole("link", { name: "WhatsApp" })).toHaveAttribute("href", new RegExp(`^https://wa\\.me/\\?text=.*${encodeURIComponent(token)}`));

  // 2. Someone else, not signed in, in another browser.
  const guestCtx = await browser.newContext();
  await sb.install(guestCtx);
  const guest = await guestCtx.newPage();
  await guest.goto(link);
  await expect(guest.getByText("from Raka ✦, with love")).toBeVisible();
  await expect(guest.getByRole("img", { name: "A sealed envelope from Raka ✦" })).toBeVisible();
  await guest.getByRole("button", { name: "Open it" }).click();
  await expect(guest.getByRole("heading", { name: "Ski trip" })).toBeVisible();
  await expect(guest.getByTestId("shared-photos").getByRole("button")).toHaveCount(2);
  await expect(guest.getByText("Secret")).toHaveCount(0); // other albums stay private
  await expect(guest.getByText("raka@example.test")).toHaveCount(0);

  // Full size through a short-lived signed URL, and download.
  await guest.getByRole("button", { name: "Open photo: First snow" }).click();
  const viewer = guest.getByTestId("shared-viewer");
  await expect(viewer.getByTestId("shared-full-image")).toBeVisible();
  expect(await viewer.getByTestId("shared-full-image").getAttribute("src")).toMatch(/\/object\/sign\/photos\/.+\?token=/);
  expect([...sb.signed.values()].every((s) => s.expires - Date.now() <= 300_000)).toBe(true);
  const download = guest.waitForEvent("download");
  await viewer.getByRole("button", { name: "Download" }).click();
  await (await download).saveAs(info.outputPath("shared.jpg"));
  expect(statSync(info.outputPath("shared.jpg")).size).toBe(SupabaseMock.JPEG.length);
  await guest.keyboard.press("Escape");

  // 3. The owner turns the link off: it stops working, for good.
  await dialog.getByRole("button", { name: "Turn off" }).click();
  await expect(dialog.getByTestId("share-list")).toContainText("turned off");
  expect(sb.shares[0].revoked_at).toBeTruthy();
  await guest.reload();
  await expect(guest.getByTestId("shared-error")).toContainText("This link has ended");
  // Old signed URLs can't be refreshed either.
  const status = await guest.evaluate(
    (t) => fetch("http://supabase.test/functions/v1/shared-photos", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ token: t }) }).then((r) => r.status),
    token,
  );
  expect(status).toBe(410);
  await guestCtx.close();
});

test("expired and made-up links explain themselves; previews still work without the Edge Function", async ({ page, context }) => {
  const sb = new SupabaseMock({ noShareFunction: true });
  const me = sb.addUser({ email: "mira@example.test", password: "pw-12345678" });
  const album = sb.seedAlbum(me.id, "Cousins", ["Tree"]);
  await sb.install(context);
  await signIn(page, me.email, me.password);
  const { dialog, link } = await makeLink(page, String(album.id), "1 day");
  await dialog.getByRole("button", { name: "Close" }).click().catch(() => page.keyboard.press("Escape"));

  // Without the function: previews and captions, and a clear note instead of the full size.
  await page.goto(link);
  await page.getByRole("button", { name: "Open it" }).click();
  await page.getByRole("button", { name: "Open photo: Tree" }).click();
  await expect(page.getByTestId("shared-viewer").getByRole("status")).toHaveText("Full-size photos aren't available on this site yet.");
  await page.keyboard.press("Escape");

  // Expired.
  sb.shares[0].expires_at = new Date(Date.now() - 1000).toISOString();
  await page.reload();
  await expect(page.getByTestId("shared-error")).toContainText("This link has ended");

  // Made up / cut short.
  await page.goto("/#/shared?t=not-a-real-token");
  await expect(page.getByTestId("shared-error")).toContainText("This album can't be opened");
  await page.goto(`/#/shared?t=${"x".repeat(43)}`);
  await expect(page.getByTestId("shared-error")).toContainText("This album can't be opened");

  // Deleting the album removes its links.
  await page.goto(`/#/album?a=${album.id}&in=account`);
  await page.getByRole("button", { name: "Delete album" }).click();
  await page.getByTestId("delete-album").getByRole("button", { name: "Delete album" }).click();
  await expect(page.getByRole("heading", { name: "In your account" })).toBeVisible();
  expect(sb.shares).toHaveLength(0);
});
