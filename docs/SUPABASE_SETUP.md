# Supabase setup (accounts and album backup)

MistleDraw's accounts use Supabase Auth. The app already knows your project's **public** URL and
**publishable** key (they are in `.env`). You only need to do the steps below once, in the Supabase
and Google dashboards. **Never** put the secret key (`sb_secret_…`) anywhere in this project.

Project: `https://fgkaziwmxjmpnknxooqt.supabase.co`

## 1. Create the profiles table (2 minutes)

1. Supabase → **SQL Editor** → **New query**.
2. Paste the whole file [`supabase/migrations/0001_profiles.sql`](../supabase/migrations/0001_profiles.sql) and press **Run**.
   It should say "Success. No rows returned". It's safe to run again.

What it does: one profile (name + picture) per account, created automatically on sign-up. Row Level
Security: each person can read and change only their own name/picture; signed-out visitors see nothing.

## 1b. Create the album backup tables and storage (2 minutes)

1. Supabase → **SQL Editor** → **New query**.
2. Paste the whole file [`supabase/migrations/0002_cloud_albums.sql`](../supabase/migrations/0002_cloud_albums.sql) and press **Run**
   (after step 1). "Success. No rows returned" means it worked. It's safe to run again.

What it does: tables `albums` and `photos`, and a **private** Storage bucket `photos` (JPEG only, 10 MB per
file). Each account reaches only its own albums, photos and files (Row Level Security on the tables and on
Storage); the owner always comes from the signed-in session, never from the app. A file can only be uploaded
for a photo row the same account just created, at the path the database chose. At most **100 photos per
account** (enforced by the database). Check: **Storage** shows a bucket `photos` marked *Private*.

Until this is run, "Back up" says "Backups aren't set up on the server yet" and nothing else changes.

## 1c. Sharing albums with a link (5 minutes)

1. **SQL Editor** → New query → paste [`supabase/migrations/0003_album_shares.sql`](../supabase/migrations/0003_album_shares.sql) → **Run**
   (after 0002). Safe to run again.
2. **Edge Functions** → **Deploy a new function** → **Via Editor**. Name it exactly `shared-photos`.
   Replace the sample code with [`supabase/functions/shared-photos/index.ts`](../supabase/functions/shared-photos/index.ts),
   add a second file named `handler.ts` with [`supabase/functions/shared-photos/handler.ts`](../supabase/functions/shared-photos/handler.ts),
   then **Deploy**. (With the Supabase CLI: `supabase functions deploy shared-photos --no-verify-jwt`.)
3. Open the function → **Details** (or Settings) → switch **off** "Verify JWT" / "Enforce JWT verification" → Save.
   People who open a shared link aren't signed in; the function checks the link itself.

Nothing to configure: Supabase gives the function its own URL and service-role key on the server. The
service-role key never goes in the app or this repository.

What it does: a link holds a random token (only its SHA-256 is stored). It works for 1, 7 or 30 days, or until
you press **Turn off** (for good). With a live link anyone can see that one album's previews and captions and
who shared it (display name only). Full-size photos come from the function as **5-minute signed URLs**.
Nothing else is reachable. Up to 10 working links per album; deleting the album removes its links.

Without step 2 the shared page still shows previews and captions, and says full-size photos aren't available yet.

## 1d. Doodle strips in the account (1 minute)

**SQL Editor** → New query → paste [`supabase/migrations/0004_doodle_style.sql`](../supabase/migrations/0004_doodle_style.sql) → **Run**.
It lets backed-up photos be "doodle" as well as "original". Until it's run, backing up a doodle strip fails with
"Couldn't back up the photo" (originals keep working).

## 2. Website addresses (URL configuration)

Supabase → **Authentication → URL Configuration**:

- **Site URL:** your live site, e.g. `https://mistledraw.vercel.app` (Vercel → your project → **Domains** shows the exact one).
- **Redirect URLs** → *Add URL* for each:
  - `https://mistledraw.vercel.app/**` (your live domain, with `/**`)
  - `https://mistledraw-*-gatha.vercel.app/**` (Vercel preview deployments; use your team's slug if it isn't `gatha`)
  - `http://localhost:5173/**` (local development)

Sign-in links and Google only return to addresses on this list.

## 3. Email sign-in

Supabase → **Authentication → Sign In / Providers → Email**:

- **Enable Email provider:** on · **Confirm email:** on
- **Minimum password length:** 8 (Authentication → Policies / Passwords, depending on the dashboard version)

Supabase's built-in email sender is for testing: it sends only a few emails per hour. Before you share
the site widely, add your own SMTP sender (Authentication → **Emails → SMTP Settings**, e.g. Resend or
Brevo, both have free plans). Optional: edit the email texts under **Emails → Templates**.

## 4. Google sign-in

**In Google Cloud** (https://console.cloud.google.com):

1. Create a project (or pick one) → **APIs & Services → OAuth consent screen**: app name *MistleDraw*, your
   support email, audience **External**, then **Publish app** when you're ready for everyone (while in
   "Testing", only test users you add can sign in).
2. **APIs & Services → Credentials → Create credentials → OAuth client ID** → type **Web application**.
   - **Authorized JavaScript origins:** your live site, e.g. `https://mistledraw.vercel.app`
   - **Authorized redirect URIs:** `https://fgkaziwmxjmpnknxooqt.supabase.co/auth/v1/callback`
3. Copy the **Client ID** and **Client secret**.

**In Supabase** → Authentication → **Sign In / Providers → Google**: switch it on, paste the Client ID and
Client secret, **Save**. (The client secret goes only into Supabase, never into this project.)

Until Google is switched on, the app says "Google sign-in isn't switched on yet" instead of sending people away.

## 5. Check it

On the live site: **Sign in → Create account** with your email → open the link in the email (same browser)
→ you land on your Profile. Then sign out and try **Continue with Google**.

## For developers

- `src/lib/auth/client.ts`: lazy Supabase client, PKCE flow (`?code=…` comes back before the `#/…` hash route).
- `src/components/auth/AuthProvider.tsx`: exchanges the code, handles `?flow=signup|recovery`, cleans the address.
- `src/lib/cloud/cloudStore.ts`: albums/photos in the account (PostgREST + Storage, own sign-in, never sends an owner id).
- `src/lib/cloud/shares.ts`: links (token in the browser, hash in the database), the shared album, signed URLs.
- `supabase/functions/shared-photos/`: `handler.ts` (tested in `tests/unit/sharedPhotosFunction.spec.ts`) + `index.ts` (Deno entry).
- `supabase/tests/profiles_test.sql`, `cloud_albums_test.sql` and `album_shares_test.sql`: permission tests. Run locally against a plain Postgres:
  `psql -v ON_ERROR_STOP=1 -d <db> -f supabase/tests/_local_auth_stub.sql -f supabase/migrations/0001_profiles.sql -f supabase/migrations/0002_cloud_albums.sql -f supabase/migrations/0003_album_shares.sql -f supabase/migrations/0004_doodle_style.sql -f supabase/tests/profiles_test.sql -f supabase/tests/cloud_albums_test.sql -f supabase/tests/album_shares_test.sql -f supabase/tests/doodle_style_test.sql`
  (the stub imitates Supabase's `auth` and `storage` schemas; never run it on the real project).
- E2E tests never call the real project: `.env.e2e` points at `http://supabase.test`, answered by `tests/e2e/supabase-mock.ts`.
