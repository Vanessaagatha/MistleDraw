import { expect, test } from "@playwright/test";
import { openBooth } from "./helpers";
import { SupabaseMock } from "./supabase-mock";

// Phase 7: the app runs under the production security headers (vercel.json, served by
// `vite preview` too) and nothing in the main flows trips the Content-Security-Policy.

test("production headers are sent and the main flows run without CSP violations", async ({ page, context }) => {
  const sb = new SupabaseMock();
  const me = sb.addUser({ email: "gatha@example.test", password: "candy-cane-42" });
  await sb.install(context);
  await context.addInitScript(() => {
    const w = window as unknown as { __csp: string[] };
    w.__csp = [];
    document.addEventListener("securitypolicyviolation", (e) => w.__csp.push(`${e.violatedDirective} ${e.blockedURI}`));
  });
  const violations = () => page.evaluate(() => (window as unknown as { __csp: string[] }).__csp);

  const res = await page.goto("/");
  const h = res!.headers();
  expect(h["content-security-policy"]).toContain("default-src 'self'");
  expect(h["content-security-policy"]).toContain("frame-ancestors 'none'");
  expect(h["x-content-type-options"]).toBe("nosniff");
  expect(h["x-frame-options"]).toBe("DENY");
  expect(h["referrer-policy"]).toBe("no-referrer");
  expect(h["permissions-policy"]).toContain("camera=(self)");
  await expect(page.getByRole("main")).toBeVisible();

  // Booth: MediaPipe (WebAssembly + model) tracks the hand, a strip prints, doodle style, saved.
  await openBooth(page);
  await page.getByRole("radio", { name: "Off" }).click();
  await page.getByRole("radio", { name: "3 photos" }).click();
  await page.getByTestId("shutter").click();
  await expect(page.getByTestId("strip-image")).toBeVisible({ timeout: 40_000 });
  await page.getByRole("radio", { name: "✎ Doodle" }).click();
  await page.getByRole("button", { name: "Save to album" }).click();
  await expect(page.getByTestId("saved-note")).toBeVisible();

  // Albums, account (Supabase), a shared link page.
  await page.goto("/#/album");
  await expect(page.getByTestId("album-shelf")).toBeVisible();
  await page.goto("/#/account");
  await page.getByLabel("Email", { exact: true }).fill(me.email);
  await page.getByLabel("Password").fill(me.password);
  await page.getByRole("main").getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page.getByTestId("profile")).toBeVisible();
  await page.goto(`/#/shared?t=${"x".repeat(43)}`);
  await expect(page.getByTestId("shared-error")).toBeVisible();

  expect(await violations()).toEqual([]);
});
