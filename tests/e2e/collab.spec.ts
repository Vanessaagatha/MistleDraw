import { expect, test, type Page } from "@playwright/test";
import { BASE_URL } from "../../playwright.config";
import { strokeCount, waitStrokes, waitTracking } from "./helpers";

const toast = (p: Page, text: string) => p.getByTestId("toast").filter({ hasText: text }).first();

test("draw together: invite, join (old link), live sync, host ends", async ({ browser }) => {
  const ctx = () => browser.newContext({ baseURL: BASE_URL, permissions: ["camera"], viewport: { width: 1280, height: 800 } });
  const host = await (await ctx()).newPage();
  const guest = await (await ctx()).newPage();

  await host.goto("/#/booth");
  await waitTracking(host);
  await host.getByRole("button", { name: "Invite friends to draw together" }).click();
  await host.getByTestId("invite-panel").getByLabel("Your name").fill("Gatha");
  await host.getByRole("button", { name: "Create invite link" }).click();
  const box = host.getByRole("textbox", { name: "Invite link" });
  await expect(box).toBeVisible({ timeout: 20_000 });
  const link = await box.inputValue();
  expect(link).toMatch(/#\/booth\?room=mistle-[a-z0-9]{8}$/);
  await host.keyboard.press("Escape");

  // Old-style #/studio links keep working.
  await guest.goto(link.replace("#/booth", "#/studio"));
  await guest.getByTestId("join-dialog").getByLabel("Your name").fill("Raka");
  const joinedOnHost = expect(toast(host, "Raka joined the canvas")).toBeVisible({ timeout: 30_000 });
  await guest.getByRole("button", { name: "Join the canvas" }).click();
  await expect(toast(guest, "You joined the canvas")).toBeVisible({ timeout: 20_000 });
  await joinedOnHost;

  // Guest only watches; host draws.
  await guest.getByRole("button", { name: "Turn camera off" }).click();
  await waitStrokes(host, 2);
  await host.getByRole("button", { name: "Turn camera off" }).click();
  await host.waitForTimeout(1500);
  const h = await strokeCount(host);
  await expect.poll(() => strokeCount(guest)).toBe(h);

  await host.getByRole("button", { name: "Session and invite link" }).click();
  await host.getByRole("button", { name: "End session for everyone" }).click();
  await expect(toast(guest, "The host ended the session")).toBeVisible();
});

test("a wrong or expired invite link explains what happened", async ({ page }) => {
  await page.goto("/#/booth?room=mistle-zzzzzzzz");
  await page.getByTestId("join-dialog").getByLabel("Your name").fill("Lost");
  await page.getByRole("button", { name: "Join the canvas" }).click();
  await expect(page.getByRole("alert").filter({ hasText: /expired|host has left/ })).toBeVisible({ timeout: 25_000 });
});
