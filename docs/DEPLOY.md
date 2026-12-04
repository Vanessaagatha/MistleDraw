# Going live: deployment checklist

MistleDraw is a static Vite site on Vercel plus a Supabase project. Pushing `main` redeploys Vercel.
Everything below is a one-time setup, except section 3, which you repeat after big changes.

## 1. Vercel

- **Project settings:** Framework **Vite**, build `npm run build`, output `dist`, Production Branch `main`.
- **Environment variables:** none needed. The public Supabase URL and **publishable** key are in the committed `.env`.
  Never add the secret key (`sb_secret_…`) or the service-role key anywhere in Vercel: the app refuses to start with one.
- **Security headers** come from `vercel.json` (same headers in `vite preview`, so the e2e tests run under them):
  - `Content-Security-Policy`: scripts only from the site itself (+ WebAssembly for MediaPipe); network only to
    the site, `*.supabase.co`, the PeerJS cloud (`0.peerjs.com`) and Google Storage (the model fallback); fonts from Google Fonts;
    no framing (`frame-ancestors 'none'`), no plugins, forms only to the site.
  - `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: no-referrer`,
    `Permissions-Policy: camera=(self)` (no microphone, location, payments), HSTS.
  - Long caching for `/assets/*` (hashed file names) and a week for the MediaPipe files.
- **If you add a new outside service** (another API, a self-hosted PeerJS server via `VITE_PEER_*`, a custom domain for Supabase),
  add its host to `connect-src` in `vercel.json`, or the browser will block it.

## 2. Supabase (see `SUPABASE_SETUP.md` for click-by-click steps)

| Step | What | Check |
| --- | --- | --- |
| 1 | SQL `0001_profiles.sql` | Table `profiles` exists |
| 1b | SQL `0002_cloud_albums.sql` | Tables `albums`, `photos`; bucket `photos` is **Private** |
| 1c | SQL `0003_album_shares.sql` + Edge Function `shared-photos` (JWT verification **off**) | Function listed as deployed |
| 1d | SQL `0004_doodle_style.sql` | Saving a doodle strip to the account works |
| 2 | URL configuration: Site URL + redirect URLs for the live domain | Email links and Google return to the site |
| 3 | Email sign-in (confirm email on) | Sign-up email arrives |
| 4 | Google sign-in | "Continue with Google" works |

All SQL files are safe to re-run. The secret/service-role key only lives inside Supabase (the Edge Function reads it from its own environment).

## 3. Smoke test on the live site (10 minutes, by hand)

Use a normal window **and** a private window (signed out). Hard-refresh first (Ctrl/Cmd+Shift+R).

1. **Home → Booth:** allow the camera; "Tracking" appears; point to draw; Undo and Clear work.
2. **Strip:** take 3 photos → the strip prints. Switch **✎ Doodle** and back. **Download** gives a JPEG.
3. **Save to album** (signed out): "Saved only on this device." Albums page shows it.
4. **Sign in** (Google and email): the import prompt offers the device photo → import → "1 of 100 photos backed up".
5. **Account album → Share → Make a link** → open the link in the private window → envelope → **Open it** → photos →
   full size → Download. **Turn off** the link → the private window's reload says the link has ended.
6. **Draw together:** invite link on a second device/phone → both see each other's strokes; the host leaves → guest sees "host left".
7. **Phone:** the booth works in portrait; the Share button opens the share sheet.
8. **Privacy check:** DevTools → Network while drawing: no video or image uploads until you press a backup/import button.
9. **Headers:** DevTools → Network → the document → Response headers show `content-security-policy`; Console shows no CSP errors.

If something fails, note the step, the browser and any Console error.
