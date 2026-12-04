import { expect, test, type Page } from "@playwright/test";
import { SupabaseMock } from "./supabase-mock";

// Accounts against a stand-in Supabase (see supabase-mock.ts): the real app, with the network service faked.

const nav = (page: Page) => page.getByRole("navigation", { name: "Main" }).filter({ visible: true });

test("create an account with email: confirm via the email link, change name, sign out, sign back in", async ({ page, context }) => {
  const sb = new SupabaseMock();
  await sb.install(context);
  await page.goto("/");
  await nav(page).getByRole("button", { name: "Sign in" }).click();
  await expect(page).toHaveURL(/#\/account$/);

  await page.getByRole("tab", { name: "Create account" }).click();
  await page.getByLabel("Email", { exact: true }).fill("gatha@example.test");
  await page.getByLabel("Password").fill("short");
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page.getByRole("alert")).toHaveText("Use at least 8 characters.");
  await page.getByLabel("Password").fill("candy-cane-42");
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page.getByTestId("check-email")).toContainText("gatha@example.test");

  // Signing in before confirming explains what to do and offers to resend.
  await page.getByRole("button", { name: "Back to sign in" }).click();
  await page.getByLabel("Email", { exact: true }).fill("gatha@example.test");
  await page.getByLabel("Password").fill("candy-cane-42");
  await page.getByRole("main").getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page.getByRole("alert")).toContainText("Please confirm your email first");
  await page.getByRole("button", { name: "Send the link again" }).click();
  await expect(page.getByRole("status").filter({ hasText: "sent the confirmation link again" })).toBeVisible();

  // Open the (latest) confirmation link in the same browser.
  const link = sb.emails.filter((e) => e.kind === "signup").at(-1)!;
  await page.goto(`/?flow=signup&code=${link.code}`);
  await expect(page.getByTestId("auth-notice")).toContainText("Your email is confirmed");
  await expect(page).toHaveURL(/\/#\/account$/); // the one-time code is gone from the address
  await expect(page.getByTestId("profile-name")).toHaveText("gatha");
  await expect(page.getByTestId("profile-email")).toHaveText("gatha@example.test");
  await expect(nav(page).getByRole("button", { name: "Profile" })).toBeVisible();

  await page.getByRole("button", { name: "Change name" }).click();
  await page.getByLabel("Your name").fill("Gatha ✦");
  await page.getByRole("button", { name: "Save name" }).click();
  await expect(page.getByTestId("profile-name")).toHaveText("Gatha ✦");

  // The session survives a reload.
  await page.reload();
  await expect(page.getByTestId("profile-name")).toHaveText("Gatha ✦");

  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(page.getByRole("heading", { name: "Sign in", exact: true })).toBeVisible();
  await page.getByLabel("Password").fill("wrong-password");
  await page.getByLabel("Email", { exact: true }).fill("gatha@example.test");
  await page.getByRole("main").getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page.getByRole("alert")).toContainText("don't match");
  await page.getByLabel("Password").fill("candy-cane-42");
  await page.getByRole("main").getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page.getByTestId("profile-name")).toHaveText("Gatha ✦");
});

test("Google: sign in comes back to where you were, with name and picture", async ({ page, context }) => {
  const sb = new SupabaseMock();
  await sb.install(context);
  await page.goto("/#/account");
  await page.getByTestId("google-sign-in").click();
  await expect(page.getByTestId("profile-name")).toHaveText("Noel Snow");
  await expect(page).toHaveURL(/\/#\/account$/);
  expect(page.url()).not.toContain("code=");
  await expect(page.getByText("Signs in with")).toBeVisible();
  await expect(page.getByText("Google", { exact: true })).toBeVisible();
});

test("forgot password: email link → choose a new password", async ({ page, context }) => {
  const sb = new SupabaseMock();
  sb.addUser({ email: "raka@example.test", password: "old-password-1" });
  await sb.install(context);
  await page.goto("/#/account");
  await page.getByRole("button", { name: "Forgot password?" }).click();
  await page.getByLabel("Email", { exact: true }).fill("raka@example.test");
  await page.getByRole("button", { name: "Send reset link" }).click();
  await expect(page.getByTestId("check-email")).toContainText("choose a new password");

  await page.goto(`/?flow=recovery&code=${sb.emails.at(-1)!.code}`);
  await expect(page.getByTestId("new-password")).toBeVisible();
  await page.getByLabel("New password").fill("new-password-2");
  await page.getByLabel("Type it again").fill("different-3");
  await page.getByRole("button", { name: "Save new password" }).click();
  await expect(page.getByRole("alert")).toHaveText("The two passwords don't match.");
  await page.getByLabel("Type it again").fill("new-password-2");
  await page.getByRole("button", { name: "Save new password" }).click();
  await expect(page.getByTestId("auth-notice")).toContainText("Your new password is set.");
  await expect(page.getByTestId("profile")).toBeVisible();
  expect([...sb.users.values()][0].password).toBe("new-password-2");
});

test("email link opened in another browser, Google switched off, no profiles table: clear messages, guests unaffected", async ({ browser }) => {
  const sb = new SupabaseMock({ googleDisabled: true, noProfilesTable: true });
  const u = sb.addUser({ email: "mira@example.test", password: "pw-123456", confirmed: false });
  const code = [...sb.codes.keys()][0] ?? (sb.codes.set("code-x", u.id), "code-x");

  const ctx = await browser.newContext();
  await sb.install(ctx);
  const page = await ctx.newPage();
  await page.goto(`/?flow=signup&code=${code}`);
  await expect(page.getByTestId("auth-notice")).toContainText("different browser");

  await page.getByTestId("google-sign-in").click();
  await expect(page.getByRole("alert").filter({ hasText: "Google sign-in isn't switched on yet" })).toBeVisible();

  // Without the profiles table, the account still works with its own data (and no name editing).
  u.confirmed = true;
  await page.goto("/#/account");
  await page.getByLabel("Email", { exact: true }).fill("mira@example.test");
  await page.getByLabel("Password").fill("pw-123456");
  await page.getByRole("main").getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page.getByTestId("profile-name")).toHaveText("mira");
  await expect(page.getByRole("button", { name: "Change name" })).toHaveCount(0);

  // Guest path: the booth and album work without signing in.
  await page.getByRole("button", { name: "Sign out" }).click();
  await page.getByRole("button", { name: "or keep going as a guest" }).click();
  await expect(page).toHaveURL(/#\/$/);
  await ctx.close();
});
