# MistleDraw — project handoff

Paste this whole file into another AI assistant (ChatGPT, Claude, …) before asking it to add features.
It describes what exists, how the code is organised, and the rules to keep.

---

## 1. What MistleDraw is

**MistleDraw — "Draw Your Christmas Magic."** A Christmas photobooth web app. You step into a hand-drawn booth, your webcam shows you, and you **draw in the air with your index finger** (hand tracking in the browser). You take **3 or 4 photos** with a timer; they become a **photo strip** (with your drawings in every frame) that "prints" out of a slot. Friends can join with an invite link and **draw together live**.

- Repo: https://github.com/Vanessaagatha/MistleDraw (branch `main`, auto-deploys to Vercel)
- **Status:** the memory-platform roadmap is complete (phases 0–7, all merged to `main`): tests and palette, albums on this device, accounts (Google + email), cloud backup (private, 100 photos), importing device photos after sign-in, sharing albums by link, the doodle strip style, and QA/deployment (security headers, accessibility, launch checklist in `docs/DEPLOY.md`). New work: branch from `main`, merge after approval. Supabase setup: `docs/SUPABASE_SETUP.md`.
- **Decisions made:** doodle look = on-device filter (later phase; frame/stickers like the reference, no AI upload) · deleting an album moves its photos to "My Christmas Memories" unless "Also delete the photos" is ticked · cloud limit 100 photos per account (Supabase free storage is ~1 GB) · sign-in = Google first, email second.
- Hosting: Vercel (project `mistledraw`, Hobby; headers in `vercel.json`). Accounts and backup: Supabase (project `fgkaziwmxjmpnknxooqt`, free plan): Auth, `profiles`, `albums`, `photos`, `album_shares`, a private `photos` bucket and the `shared-photos` Edge Function. Device albums live in the browser (IndexedDB); account copies only when the user presses a backup/import button. No paid APIs.
- Everything camera-related runs **locally in the browser**. Video is never uploaded or sent to friends.

## 2. Tech stack (exact versions)

| Package | Version |
| --- | --- |
| React / React DOM | 19.3 |
| Vite | 8.4 (requires Node 20.19+ or 22.12+) |
| TypeScript | 7.0 (`erasableSyntaxOnly`: **no constructor parameter properties, no enums**) |
| Tailwind CSS | 4.3 via `@tailwindcss/vite` (theme in `src/index.css` with `@theme`, no tailwind.config) |
| @mediapipe/tasks-vision | 1.2.3 (Hand Landmarker, VIDEO mode, GPU → CPU fallback) |
| peerjs | 1.5.5 (WebRTC data channels for drawing together) |
| framer-motion | 14.14 |
| lucide-react | 1.87 |
| oxlint | 1.94 (lint) |

No router library (tiny hash router). No state library. No backend.

## 3. User flow

0. **Main navigation** (home, album, account): Home · Enter the Booth · My Album · Draw Together · Sign in / Profile. A pill bar at the top from 1024 px, a tab bar at the bottom on phones and tablets (`components/ui/MainNav.tsx`). Inside the booth a compact nav: Home + My Album. The Sign in item is hidden when Supabase isn't configured.
1. **Home (`#/`)**: an original hand-drawn Christmas photobooth SVG draws itself line by line (sign "MISTLEDRAW", lights, snow, red curtain, stool, mirror, wreath, candy cane, hot cocoa). The "featured strips" window shows the user's last 5 strips (thumbnails in localStorage). Footer: How it works / Draw together / Privacy (info sheet dialog).
2. Click **enter** → red velvet curtains close and open → **Booth (`#/booth`)**.
3. **Booth: "Strike a Pose"**: camera in an inked rounded frame on candy-cane wallpaper.
   - ☝️ **Point** (index finger up, others curled) = pen down; ✋ **any other pose** = pen up. A live gesture guide shows which is detected.
   - Ink colours (5), undo (button + Ctrl/Cmd+Z), clear (with confirmation), mirror toggle, camera toggle, settings (webcam choice, steadiness, hand-skeleton overlay, live fps/ms/GPU-CPU).
   - **Air drawing switch** ("Draw" / "Drawing off", next to the ink colours, remembered in localStorage `mistledraw:draw`). Off = a plain photobooth: hand tracking pauses, no cursor or gesture guide, the shutter still works. Existing drawings stay until **Clear** (trash icon) removes them; **Undo** removes your last stroke.
   - **Shots 3 | 4** switch (remembered in localStorage) + frame tiles. **Timer Off / 3s / 5s / 10s.** Red **shutter** starts the session: per shot countdown → "Pose!" → flash → thumbnail fills the tile → "Next pose!".
   - **Print-out**: the strip slides out of a doodle printer slot and develops from sepia to colour. A **Strip style: Original | ✎ Doodle** switch (remembered, `mistledraw:strip-style`) re-makes the strip on screen from the same shots. Actions: **Download** (JPEG), **Share** (Web Share API, phones), **Take another**, Back.
   - **Doodle look (`lib/booth/doodle.ts`, all on the device, nothing uploaded):** each frame gets bold ink lines (difference of two blurs of the brightness, dark side only, thickened 3×3, specks dropped) over flat cel shading (smoothed colour, brightness in 4 soft-edged bands, saturation ×1.35) with a pastel wash (frost, mint, butter, blush) in light areas; worked at 3/4 size (`DOODLE` holds the knobs). The strip is cranberry with faint dots, ink-framed frames and original stickers: washi tape, a "merry :3" tag, white die-cut stickers (wide white border, bold ink line, coloured stitching): star/heart/clover buttons, two holly bunnies, camera and heart line doodles, "MistleDraw" + date, and a snowman with holly peeking from the bottom (900 px wide, footer 290 px). Deterministic (same shots → same image). In an album, an original strip has **Make a doodle copy** (frames are cut back out of the original's known layout, `extractFrames`); the copy is a new photo next to the original, on the device or in the account.
4. **Saving and My Album.** Nothing is kept automatically. On the print-out, **Save to album** (album picker, default "My Christmas Memories", or "+ New album…") stores the full-size JPEG in IndexedDB on this device; "Saved in …" then links to the album. The same image is never stored twice (SHA-256 content hash).
   - `#/album`: the shelf of albums (taped scrapbook covers, photo counts, "New album") + a storage note with usage. Older localStorage previews (from before albums) appear under "Earlier previews" with a Remove button.
   - `#/album?a=<id>`: one album: strips hang from a string; Rename; Delete album (not the default one): photos move to the default album unless "Also delete the photos" is ticked.
   - Photo viewer: full-size image, caption (≤200 chars), Set as cover, Download (`mistledraw-<album>-<yyyymmddhhmm>.jpg`), Move to album, Delete photo (confirm).
   - The home booth window shows the newest saved strips.
   - **Backup to the account (signed in only, always on an explicit press):** My Album gets two tabs, **On this device** and **In my account** (`#/album?in=account`, `&a=<id>` for one album). A device album shows **Back up to my account** (progress "Backing up 2 of 5…", failures listed with **Try again**), a "backed up" badge per photo, and "Every photo here is backed up" + **Open in my account**. The photo viewer has **Back up** / "Backed up". The print-out has an unticked **Also back up to my account** box. Device copies are never deleted by a backup. A device album backs up into the account album with the same name (the default album into the default). Account albums have the same actions (new, rename, delete with/without photos, caption, cover, move, download, delete photo); deleting there never touches device copies. The account keeps up to 100 photos ("N of 100 photos backed up").
   - **Bringing guest photos into the account (`components/album/ImportPrompt.tsx`):** after signing in, if this device has saved photos the account doesn't have yet (by content hash) and that weren't offered to this account on this device before, a dialog opens: "Your Christmas memories are waiting!", how many photos, a grid to pick them (Select all/none, all ticked at first), **Import N photos** (progress "Importing 2 of 5…"), failures stay selected for **Try again**, **Not now**. Each photo goes into the account album with the same name. Device copies are never deleted; photos already in the account are never listed or uploaded again. It never opens inside the booth. Also opened by **Move photos from this device** (Profile, and the "In my account" shelf). "Offered" hashes are kept per account in localStorage `mistledraw:import-offered:<userId>`; strips saved while signed in count as offered (the print-out already asked).
5. **Accounts (`#/account`)**, always optional (guests can do everything else):
   - Signed out: **Continue with Google** (checks first that Google is switched on in Supabase), or email: **Sign in** / **Create account** (password ≥ 8, confirmation email, "Send the link again"), **Forgot password?** (email link → "Choose a new password"), "or keep going as a guest".
   - Signed in: **Profile**: picture (from Google) or initial, name (editable, stored in `profiles`), email, sign-in method, **Sign out**.
   - Return from Google/email links: PKCE `?code=…&flow=signup|recovery` is exchanged by `AuthProvider`, the address is cleaned to `#/account` (or where you were before Google), and a one-time notice explains the result (e.g. link opened in another browser).
6. **Sharing an album (`components/share/`)**: an account album has **Share** → dialog with the album sealed in a doodle envelope: "The link works for 1 day / 7 days / 30 days" → **Make a link** → the envelope seals, "sealed and ready to send", the link (shown once, never stored) with Copy, WhatsApp and the phone's share sheet; "Links for this album" lists each link (works until / expired / turned off) with **Turn off**. Opening `#/shared?t=<token>` (no account needed): a sealed envelope "from <name>, with love" → **Open it** → the envelope opens and the album appears (previews, captions, "this link works until …"); a photo opens full size (5-minute signed URL) with Download. Expired/turned-off/made-up links get a clear page. Device albums are shared by backing them up first.
7. **Draw together**: "Draw together" → name → "Create invite link" → share link (`#/booth?room=mistle-xxxxxxxx`, copy or WhatsApp). Up to 6 people. Everyone draws on their own camera; strokes and named cursors sync live. Join/leave/clear toasts; the host can end the session. Old links `#/studio?room=…` still work. The nav's **Draw Together** opens `#/booth?invite=1`, which opens the invite panel (the param is dropped after use).

## 4. Architecture

```
webcam ─▶ <video> ─▶ MediaPipe HandLandmarker (21 landmarks per frame)
                         │
       gestures.ts classify (point/open/pinch/fist) + One Euro smoothing of index tip
                         │  HandFrame written to a React ref (no re-render per frame)
                         ▼
       PenEngine: point = pen down → DrawOps (start / append / end)
                         │
       StrokeStore.apply(op)  ◀───────  CollabRoom (PeerJS/WebRTC) ◀──▶ friends
                         │
       Stage: ink canvas (finished strokes, redrawn only on change)
              + live canvas (strokes in progress, cursor, sparkles, friends' cursors)
                         │
       useShootSession: capture frame (renderScene) ×3/4 → composeStrip → JPEG
```

Albums (`lib/album/`): `db.ts` is a tiny IndexedDB wrapper (database `mistledraw` v1; stores `albums`, `photos` (metadata + small preview, indexes `albumId`, `contentHash`), `files` (full JPEG blob by photo id), so lists never load every JPEG). `albumStore.ts` has all operations (create/rename/delete album, save/caption/cover/move/delete photo, recent photos), validates names (1–60) and captions (≤200), turns "disk full" into a friendly message, asks `navigator.storage.persist()` after the first save, and notifies listeners in this tab and other tabs (BroadcastChannel). `hooks/useAlbums.ts` re-queries on every change. Writes resolve only after the transaction commits. Never `await` non-IndexedDB work (hashing, fetch) inside `tx()`: it would end the transaction early.

Accounts (`lib/auth/`, `components/auth/`, `hooks/useAuth.ts`): `client.ts` builds the Supabase client lazily (separate chunk) with `flowType: "pkce"` and `detectSessionInUrl: false`; it refuses to run with an `sb_secret_` key. `AuthProvider` owns the session (status disabled/loading/signed-out/signed-in), the profile (from `profiles`, falling back to the account's metadata if the table is missing) and all actions; errors become friendly messages (`lib/auth/errors.ts`). Database: `supabase/migrations/0001_profiles.sql` (table + RLS + sign-up trigger), tested by `supabase/tests/profiles_test.sql`.

Albums in the account (`lib/cloud/`, migration `0002_cloud_albums.sql`): tables `albums` and `photos` (metadata + the same small `thumb`; `file_ready` turns true only via the `mark_photo_uploaded` RPC, which checks the file exists) and the private bucket `photos` with files at `<owner id>/<photo id>.jpg` (path generated by the database). RLS everywhere; `owner_id` defaults to `auth.uid()` and isn't insertable; column grants limit what can change; triggers keep the cover inside its album, keep the default album, and cap 100 photos per account (advisory lock). RPCs: `ensure_default_album`, `delete_album(p_album, p_delete_photos)` (returns file paths to remove), `mark_photo_uploaded`. Upload = insert row → upload file (`upsert: false`) → mark uploaded; a retry finishes a half-done upload; the same image is never stored twice per account (`unique(owner_id, content_hash)`). `cloudStore.ts` maps rows to the same `Album`/`Photo` shapes as the device store; `lib/album/source.ts` (`AlbumSource`: `deviceSource` / `accountSource`) lets the shelf, album and viewer screens work on either. "Backed up" on the device = the photo's content hash exists in the account (`useBackedUp`), so it's per account and needs no extra local fields. `lib/cloud/backup.ts` runs a backup one photo at a time and collects failures for retry; `importDevicePhotos` does the same across several albums with one progress count and stops once the account is full. `lib/cloud/importOffer.ts` keeps the "offered" bookkeeping and lets buttons open the import dialog (`requestImport`).

Sharing (`lib/cloud/shares.ts`, migration `0003_album_shares.sql`, Edge Function `supabase/functions/shared-photos`): the browser makes a 256-bit token (base64url, 43 chars) and stores only its SHA-256 in `album_shares` (album must be your own; expiry 1 h–30 days checked by a trigger; ≤10 live links per album; revoke is one-way and uses the server's time; links cascade with the album). The link carries the token after `#`, so it never reaches a server log. `shared_album(token)` (security definer, callable by anon) returns album name, sharer's display name, expiry and photo previews/captions, never ids of owners, emails or paths; errors `share_not_found` / `share_expired`. `shared_album_paths(token)` is executable only by the service role: the Edge Function calls it and returns 5-minute signed URLs (`createSignedUrls`). The page re-asks for URLs when they're about to expire. The function's logic is in `handler.ts` (no Deno APIs, unit-tested in Node); `index.ts` wires Deno + supabase-js.

Key ideas:
- **Separation:** `src/lib/**` is plain TypeScript (no React). Hooks own lifecycles. Components are UI only.
- **Per-frame data lives in refs**; React state only changes when status or gesture changes.
- **Strokes are in "selfie space"**: normalized coordinates (0..1) of the *mirrored* camera image. The same stroke lands on the same spot on any screen size, on friends' screens and in photos. The camera uses `object-fit: cover`; `lib/drawing/geometry.ts` (`coverTransform`, `toStage`) maps between spaces. Screen, collaborators and strip frames all use the same math.
- **Every change to the drawing is a `DrawOp`** applied through `StrokeStore.apply()`, locally and from peers alike.

### Data model
```ts
type DrawOp =
  | { type: "start"; id; author; color; size; u; v }
  | { type: "append"; id; points: number[] }   // flat [u0,v0,u1,v1,…]
  | { type: "end"; id } | { type: "remove"; id } | { type: "clear" };
interface Stroke { id; author; color; size /* px at 900px-tall stage */; points: number[]; done: boolean }
```

### Collaboration protocol (`lib/collab/protocol.ts`, version 1)
Star topology: the host relays. Guest→host: `hello`, `op`, `presence`, `presence-off`. Host→guest: `welcome` (participants + all strokes, including in-progress), `reject` (full/version), `participants`, `op`, `presence`, `presence-off`, `ended`. **Every incoming message is validated** (types, coordinate ranges, sizes, colour format, id format). A guest may only start/append/end/remove **its own** strokes; anyone may `clear`. The signaling server is the PeerJS cloud by default; it can be self-hosted with `VITE_PEER_HOST/PORT/PATH/SECURE`.

## 5. File map

```
supabase/migrations/            SQL to run in the Supabase SQL Editor (0001_profiles.sql, 0002_cloud_albums.sql, 0003_album_shares.sql, 0004_doodle_style.sql)
supabase/functions/shared-photos Edge Function: signed URLs for a shared album (handler.ts + index.ts)
supabase/tests/                 RLS tests for plain Postgres (+ _local_auth_stub.sql)
docs/SUPABASE_SETUP.md          one-time dashboard setup (URLs, email, Google)
scripts/prepare-mediapipe.mjs   runs before dev/build: copies MediaPipe WASM to public/mediapipe/wasm,
                                downloads hand_landmarker.task to public/models (both git-ignored)
src/
  App.tsx                       routes (#/ home, #/booth?room=|invite=1, #/album?a=&in=account, #/account, #/shared?t=), curtain transition, main-nav targets, lazy-loads the booth
  index.css                     theme tokens (@theme), .paper / .paper-soft / .booth-stripes / .hand, doodle draw-in CSS
  config/  vision.ts (model paths, thresholds, smoothing presets) · palette.ts (COLORS, INKS, PEOPLE_COLORS) · booth.ts (TIMERS, SHOT_COUNTS)
  lib/vision/   handTracker.ts (load + detect, monotonic timestamps) · gestures.ts · oneEuroFilter.ts · types.ts
  lib/drawing/  types.ts · strokeStore.ts · penEngine.ts · geometry.ts · render.ts (glow stroke)
  lib/booth/    scene.ts (renderScene: camera + strokes into any canvas; downloadBlob) · strip.ts (composeStrip, thumbnail)
                doodle.ts (doodleFrame, composeDoodleStrip, extractFrames, doodleFromStrip)
                gallery.ts (legacy: old localStorage previews, read + remove only)
  lib/collab/   protocol.ts · room.ts (CollabRoom) · errors.ts
  lib/album/    db.ts (IndexedDB wrapper) · albumStore.ts (all album operations) · format.ts · source.ts (AlbumSource: device / account)
  lib/cloud/    shares.ts (links, shared album, signed URLs) · cloudStore.ts (albums/photos/files in the account, friendly errors) · backup.ts (device → account, progress, failures, multi-album import) · importOffer.ts
  lib/auth/     client.ts (lazy Supabase client, PKCE, provider check) · errors.ts (friendly messages)
  hooks/        useAuth (context + types) · useAlbums (useAlbumList, useAlbumPhotos, useRecentThumbs, useBackedUp) · useCamera · useHandTracking · useDrawingEngine · useShootSession · useCollab · useIdentity · useToasts · useHashRoute
  components/
    home/       BoothHome · DoodleBooth (the SVG) · InfoSheet · Curtains
    album/      AlbumPage (device/account tabs) · AlbumShelf · AlbumDetail · BackupPanel · ImportPrompt · PhotoViewer · NameDialog
    share/      ShareDialog (owner) · SharedAlbumPage (#/shared) · Envelope (doodle envelope, opens/seals)
    auth/       AuthProvider · AccountPage · SignInPanel · ProfilePanel (+ NewPasswordPanel) · fields
    booth/      BoothPage (main screen) · BoothControls · ShotTiles · PrintOut · SaveToAlbum
    studio/     Stage (video + 2 canvases) · GestureCoach · TrackingStatus · SettingsPanel · InvitePanel · JoinDialog
                Participants · Dialog · Toasts · StudioMessage (camera/model messages)
    effects/    Snowfall (tone "light" | "dark")
    ui/         Buttons (PrimaryButton, SecondaryButton, IconButton) · Logo (StarMark) · MainNav
```

## 6. Design system

- **Look:** a hand-drawn Christmas photobooth: warm paper, inked outlines, small offset "sticker" shadows, candy-cane stripes, doodles. Playful but tidy. **Avoid** generic dashboards, piles of cards, and gradients.
- **Colours:** one source, `src/config/palette.ts` (`COLORS`), mirrored as `--color-*` tokens in `src/index.css` (`@theme`). The test `tests/e2e/palette.spec.ts` fails if they drift. **Never hard-code a hex in components or lib**: canvas/SVG code uses `COLORS.x`, classes use `bg-ink`, `text-berry`, `shadow-[3px_3px_0_var(--color-ink)]` etc.
  - Brand: Pine `ink`/`forest` #173B32 · Warm Cream `paper` #F7F1E7 · Cranberry `berry` #A6464F · Champagne Gold `gold` #C6A66B · Frost Blue `frost` #B8D1D5
  - Shades: `forest-deep` #0E2620 · `forest-light` #24503F · `leaf` #4E8466 · `paper-light` #FCF8F1 · `snow` #FFFCF6 · `berry-light` #C25F68 · `berry-deep` #843540 · `gold-light` #DCC395 · `gold-deep` #8A6C35 · `frost-deep` #3D6F78 · `mint` #86C6A0 (status green)
  - Exceptions: `PEOPLE_COLORS` (name tags) and the WhatsApp brand green (both in palette.ts), and the Google "G" logo colours in `components/auth/fields.tsx` (Google's branding).
- **Fonts:** Fredoka (UI and headings), Caveat (handwritten notes, `.hand`). Loaded from Google Fonts in `index.html`.
- **Surfaces:** `.paper` (inked border + offset shadow), `.paper-soft` (light, for overlays). Primary button = red fill + ink border + offset shadow.
- **Ink:** glowing light trails: outer glow + bright core (`lib/drawing/render.ts`).
- **Accessibility:** labelled controls, `role=radiogroup`/`radio` for choices, Escape closes dialogs, `prefers-reduced-motion` respected.

## 7. Rules to keep (important)

1. **No fake or simulated camera / hand detection.** Real `getUserMedia` + real MediaPipe only.
2. **Privacy:** never upload or send camera video. Collaboration sends only strokes, cursor positions and names.
3. **Always stop camera tracks** when leaving the booth, turning the camera off, or closing the tab (`useCamera` does this).
4. **Keep gesture detection separate from UI rendering** (`lib/` vs `components/`).
5. **Validate everything from peers** (`protocol.ts` parsers). Bump `PROTOCOL_VERSION` on incompatible message changes.
6. **TypeScript 7 with `erasableSyntaxOnly`:** no `constructor(private x)` and no `enum`.
7. **No unnecessary libraries.** Backend = Supabase only (decided). Frontend uses only the **publishable** key (`.env`, public by design); the secret key never goes in this repo. Every table has Row Level Security; never trust a user id sent by the client.
8. **Every user-facing state has an error message and a way out:** camera blocked, no camera, camera busy or unplugged, insecure page, model download failure (retry), hand lost, invalid invite link, host left.
9. After changes: `npm run typecheck`, `npm run lint`, `npm run build` and `npm run test:e2e` must pass.
10. Colours only from `src/config/palette.ts` / the CSS tokens (see section 6).
11. **Security headers:** `vercel.json` holds the Content-Security-Policy (also served by `vite preview`, so e2e runs under it). A new outside host must be added to `connect-src` there; `tests/e2e/production.spec.ts` fails on any CSP violation.
12. **Contrast:** text on paper needs at least 4.5:1. For faded ink text use `text-ink/70` or darker (`/60` only for input placeholders).

## 8. Run, build, deploy

```bash
npm install
npm run dev        # http://localhost:5173 (needs https or localhost for the camera)
npm run build      # typecheck + production build into dist/
npm run lint
npm run test:e2e   # Playwright end-to-end tests (see section 9)
```
Vercel: import the repo; Vite defaults (build `npm run build`, output `dist`). No env vars needed in Vercel: the public Supabase URL + publishable key are in the committed `.env` (override in `.env.local`, git-ignored). Pushing to `main` redeploys. `vercel.json` adds the security headers and caching. Going live and the manual smoke test: `docs/DEPLOY.md`.

## 9. Tests

`npm run test:e2e` runs Playwright (`playwright.config.ts`, specs in `tests/e2e/`). It:
- builds the fake webcam videos once (`tests/fixtures/build-videos.mjs` → `tests/fixtures/video/*.y4m`, git-ignored) from MediaPipe's own hand photos (`pointing_up.jpg`, `victory.jpg`), drawn in a browser canvas, so no ffmpeg is needed. Needs internet the first time.
- builds the app with `.env.e2e` (`npm run build:e2e` → `dist-e2e/`), which points collaboration at a **local PeerJS server** (`tests/peer-server.mjs`, port 9000), and serves it on port 4180.
- runs full Chromium (`channel: "chromium"`, needed for the camera-permission tests) with a fake camera, so real MediaPipe detection, drawing, strips and errors are exercised.

Unit tests (`tests/unit`, run in Node by the `unit` project with `fake-indexeddb`): the shared-photos Edge Function handler (statuses, no paths in answers, CORS); the album store (default album, validation, duplicates, cover fallback, delete/move, notifications). `npm run test:unit` runs only these.

Database tests: `supabase/tests/profiles_test.sql`, `cloud_albums_test.sql` and `album_shares_test.sql` + `doodle_style_test.sql` (links: hash only, expiry bounds, limit, revoke for good, other users and anon locked out, paths only for the service role, expired/unknown tokens, cascade) on a plain Postgres 16 (see docs/SUPABASE_SETUP.md): ownership, no owner spoofing, storage upload/read/delete rules, cover rules, default album, delete_album, the 100-photo limit, isolation between accounts, anon blocked, account-delete cascade.

Auth e2e tests use `tests/e2e/supabase-mock.ts`: the e2e build points at `http://supabase.test` and the mock answers GoTrue/PostgREST/Storage calls (including albums, photos, the RPCs and the `photos` bucket, with the same ownership rules), so no real accounts, emails or uploads. It can simulate a failed upload (`failUploads`) and a full account (`photoLimit`). For sharing it runs the real Edge Function handler and serves signed URLs; `noShareFunction` pretends it isn't deployed.

E2E specs: home, nav, palette, album, cloud (backup from print-out and album, account albums, retry, limit, isolation, sign-out), production (security headers sent, home → booth → strip → doodle → album → sign-in → shared link with zero CSP violations), doodle (switch style on the print-out, no network use, save both, doodle copy from the album), share (link, guest opens it in another browser, signed full-size + download, turn off, expired/made-up links, no Edge Function, album delete removes links), import (prompt after sign-in, selection, retry, no duplicates, device copies kept, per-account offer, Not now), auth (email sign-up + confirm, Google, password reset, edge cases), tracking, drawing, drawing-toggle, strip (3/4 shots, download), camera cleanup, model error, permission denied, no camera, collab (two browsers), mobile.

**Not covered:** real Supabase/Google sign-in and real emails (needs the dashboard setup; check by hand), a live hand on a real webcam (lighting, angles), the public PeerJS cloud server, real-world networks (strict NATs), Safari/iOS, and the Share button on real phones.

## 10. Known limitations

- Peer-to-peer works best for 2–6 people; strict school/office networks can block it. The session lives in the host's tab.
- Only "point" draws; pinch and fist are detected but unused.
- Device albums live only in this browser. Clearing site data deletes them; Safari can evict storage of sites you haven't visited for a while (we request persistence, but browsers may refuse). Back up to an account to keep copies.
- Backup matches device albums to account albums by name: renaming a device album later backs up into a new account album. There's no "save to this device" for account photos yet (Download works); the import prompt only sees this browser's albums (each device is offered separately).
- If removing a file fails after its photo row was deleted, the file stays in Storage (invisible and private, but it uses space).
- Fonts come from Google Fonts (network).
- QA (Phase 7): `npm audit` clean; no secrets in `dist/` or git history; no source maps shipped; main bundle ~155 KB gzipped (MediaPipe wasm + model ~20 MB, cached); axe-core finds no issues on home, booth, albums, account and shared pages.

## 11. Ideas / roadmap (not built yet)

- **Phase 3 (brushes and magic):** snow brush, sparkle/star stamps, garland and light-string brushes, rainbow ink, glitter particles, use the **pinch** gesture to switch brush or colour.
- **Strip extras:** more doodle themes (pine or cream strips, other sticker sets), a caption on the strip, a GIF/boomerang version. An AI "chibi" redraw was considered and rejected for now (it would send faces to an outside service and cost money).
- **Phase 4 (Christmas card studio):** turn a strip or frame into a card with a greeting.
- **Phase 5 (challenges + gallery):** "draw a tree in 30 s" challenges, a personal gallery (IndexedDB for full-size strips).
- **Phase 6:** performance tuning, optional self-hosted PeerJS server, PWA/offline.

---

### Prompt template for the other AI

> You are continuing development of **MistleDraw** (details above). Read the whole brief first.
> Task: **[describe the feature]**.
> Requirements: keep the architecture (lib = logic, hooks = lifecycle, components = UI), the design system (paper/ink Christmas doodle style, colours and fonts above) and all the rules in section 7. Don't break existing features or tests. Show complete changed files, list new files, and say what you could not test.
