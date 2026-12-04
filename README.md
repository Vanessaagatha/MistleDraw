# MistleDraw

**Draw Your Christmas Magic.**

MistleDraw is a Christmas-themed web app where you draw in the air with your hand. Your webcam sees your hand, [MediaPipe Hand Landmarker](https://ai.google.dev/edge/mediapipe/solutions/vision/hand_landmarker) finds its 21 landmarks, and a glowing cursor follows the tip of your index finger. Camera work runs locally in the browser and no video ever leaves your device. Accounts are optional.

> **Status:** a Christmas photobooth: a hand-drawn booth to step into, air drawing with your finger, 4-shot photo strips, and drawing together with friends.

## Features

**Navigation**
- Home · Enter the Booth · My Album · Draw Together · Sign in/Profile: a pill bar on wide screens, a tab bar on phones and tablets, and a compact Home/Album nav inside the booth

**Doodle strips**
- On the print-out, switch **Original | ✎ Doodle**: pastel colours and ink outlines on a cranberry strip with hand-drawn stickers and a peeking snowman. Made on your device; nothing is uploaded
- Any saved original strip can get a **doodle copy** from the album

**My Album**
- **Save to album** on the print-out keeps the full-size strip on this device (IndexedDB). Nothing is saved without pressing it, and nothing is uploaded
- Albums: "My Christmas Memories" plus your own; create, rename, delete (photos move to the default album unless you choose to delete them)
- Photos: caption, set as album cover, move, download, delete; the same strip is never stored twice
- Signed in: **Back up to my account** per album or photo (or "Also back up" on the print-out), with progress and retry. Backups go to a private Supabase bucket only you can read; device copies are kept. Up to 100 photos per account. An **In my account** tab has the same album actions
- **Share** an album in your account with a link (1, 7 or 30 days; turn it off any time). Friends open it without an account: a doodle envelope "from you, with love" opens to the album; full-size photos use 5-minute signed links
- After signing in, photos you saved as a guest are offered to your account ("Your Christmas memories are waiting!"): pick which ones, import with progress and retry, no duplicates, device copies kept

**Accounts (optional)**
- Sign in with **Google** or **email** (confirmation email, forgot password). Guests can use everything without an account
- Profile with your name and picture
- One-time setup in the Supabase and Google dashboards: [docs/SUPABASE_SETUP.md](docs/SUPABASE_SETUP.md)

**The doodle booth (home)**
- An original hand-drawn Christmas photobooth that draws itself line by line when the site loads (sign, lights, snow, curtain, stool, mirror, wreath, candy cane, hot cocoa)
- Press **enter**: red velvet curtains close and open into the booth
- The "featured strips" window shows your latest strips (small previews kept on this device)
- How it works, Draw together and Privacy notes in a small info sheet

**Inside the booth: "Strike a Pose"**
- Your camera in an inked frame on candy-cane wallpaper; a glowing brush follows your fingertip
- ☝️ **Point** to draw, ✋ **open your hand** to lift; undo (or Ctrl/Cmd+Z), clear, 5 ink colours; a live gesture guide
- **Draw / Drawing off** switch: turn air drawing off for plain photos (hand tracking pauses). The trash button clears any drawing
- **Shutter + timer (Off / 3s / 5s / 10s):** 4 shots, each with a countdown, "Pose!" and a flash; frames fill the 1–4 tiles
- **Photo strip:** the 4 frames (with your drawings) become a classic strip with a "MistleDraw" footer and date. It **prints out of a slot**, develops from sepia to colour, then **Download**, **Share** (phones) or **Take another**
- Mirror and camera toggles, settings (webcam, steadiness, hand skeleton, live stats)

**Draw together (peer-to-peer)**
- **Draw together → Create invite link**, then share the link (copy or WhatsApp). Up to 6 people.
- Everyone draws from their own camera and sees everyone's strokes and cursors (with name tags) live
- Join, leave and clear notifications; the host can end the session; latecomers receive the whole canvas
- **Only strokes, cursor positions and names are shared, never camera video.** Data goes directly between browsers over encrypted WebRTC data channels.

**Studio and tracking**
- MediaPipe Hand Landmarker (21 landmarks), GPU with CPU fallback, One Euro smoothing, gesture recognition
- Settings: webcam choice, mirror, steadiness, hand-skeleton overlay, live fps / ms / GPU-CPU stats
- Handles: permission denied, no camera, camera busy or unplugged, insecure page, unsupported browser, model download failure (retry), hand leaving the frame, invalid or expired invite links, host leaving
- The camera always stops when you leave the studio, turn it off, or close the tab

## Requirements

- **Node.js 20.19+ or 22.12+** (required by Vite 8)
- A modern browser: Chrome, Edge, Firefox or Safari (desktop or mobile)
- A webcam, and the page served over **https** or **localhost** (browsers block cameras elsewhere)

## Getting started

```bash
npm install
npm run dev
```

Open the URL Vite prints (usually http://localhost:5173), press **enter** on the booth, and allow the camera.

Before starting, `npm run dev` and `npm run build` run `scripts/prepare-mediapipe.mjs`, which:
1. copies MediaPipe's WebAssembly runtime from `node_modules` into `public/mediapipe/wasm/`, and
2. downloads the Hand Landmarker model (about 7.8 MB) into `public/models/` the first time.

Both folders are generated and git-ignored. If the model can't be downloaded at build time, the app loads it from Google's CDN at runtime instead. The model still runs locally either way.

### Scripts

| Command | What it does |
| --- | --- |
| `npm run dev` | Start the dev server |
| `npm run build` | Type-check and build to `dist/` |
| `npm run preview` | Serve the production build locally |
| `npm run typecheck` | TypeScript only |
| `npm run lint` | Lint with oxlint |
| `npm run test:e2e` | All tests: unit (Node) + end-to-end (Playwright, fake webcam video, local PeerJS server) |
| `npm run test:unit` | Unit tests only (album store on an in-memory IndexedDB) |
| `npm run test:videos` | Build the fake webcam videos only |

### Tests

```bash
npx playwright install chromium   # once, if Chromium isn't installed yet
npm run test:e2e
```

The first run downloads two MediaPipe hand photos and turns them into fake webcam videos (`tests/fixtures/video/`). The tests build the app into `dist-e2e/`, start a local PeerJS server for the "draw together" tests, and drive full Chromium.

### Colours

All colours live in `src/config/palette.ts` and the matching `--color-*` tokens in `src/index.css`: Pine #173B32, Warm Cream #F7F1E7, Cranberry #A6464F, Champagne Gold #C6A66B, Frost Blue #B8D1D5.

## Deploy to Vercel

1. Push this folder to a GitHub repository.
2. In Vercel, click **Add New → Project** and import the repository. Vercel detects Vite automatically:
   - Build command: `npm run build`
   - Output directory: `dist`
3. Deploy. The build step downloads the model, so the deployed site serves everything from its own domain.

No environment variables are needed in Vercel: the public Supabase URL and publishable key are in `.env` (safe to publish; the database is protected by Row Level Security). Never add the secret key. Vercel serves over https, so the camera works.

`vercel.json` sends security headers (a strict Content-Security-Policy, no framing, camera only for this site) and caching rules. The full go-live checklist, including the Supabase steps and a 10-minute smoke test, is in [`docs/DEPLOY.md`](docs/DEPLOY.md).

### Collaboration server (optional)

Browsers find each other through a small "signaling" server, then connect directly. By default MistleDraw uses the free public **PeerJS cloud** server, so there's nothing to set up. To run your own [PeerJS server](https://github.com/peers/peerjs-server) instead, set these in Vercel (or `.env.local`):

| Variable | Example |
| --- | --- |
| `VITE_PEER_HOST` | `peer.example.com` |
| `VITE_PEER_PORT` | `443` |
| `VITE_PEER_PATH` | `/myapp` |
| `VITE_PEER_SECURE` | `true` |

Limits of peer-to-peer: it works best for 2–6 people. Very strict school or office networks can block direct connections; the app then shows a clear message. The session lives in the host's tab, so it ends when the host leaves.

## How it works

```
webcam ─▶ <video> (full-screen stage) ─▶ MediaPipe HandLandmarker ─▶ 21 landmarks
                                                     │
                       gesture classifier + One Euro smoothing (index tip)
                                                     │ hand frame (ref, no re-render)
                                                     ▼
            PenEngine: point = pen down → DrawOps (start / append / end)
                                                     │
                     StrokeStore.apply(op) ◀──────── CollabRoom (WebRTC) ◀──▶ friends
                                                     │
                Stage: ink layer (finished strokes) + live layer (cursor, sparkles, friends)
```

- `src/lib/vision/`: tracker, gestures, smoothing (no React)
- `src/lib/drawing/`: stroke model, store, pen engine, renderer, snapshot (no React)
- `src/lib/collab/`: message protocol with validation of every incoming message, and the peer-to-peer room
- `src/hooks/`: lifecycles (camera, tracking, drawing engine, collaboration)
- `src/components/`: UI only

Strokes are stored in "selfie space" (normalized coordinates of the mirrored camera image), so a stroke sits on the same spot of the picture on every screen size and on every friend's screen.

## Project structure

```
scripts/prepare-mediapipe.mjs   copies WASM + downloads the model
src/
  config/        vision.ts · palette.ts · booth.ts
  lib/vision/    handTracker · gestures · oneEuroFilter · types
  lib/drawing/   types · strokeStore · penEngine · geometry · render
  lib/booth/     scene (render a frame) · strip (compose the strip) · gallery (recent strips)
  lib/collab/    protocol · room · errors
  lib/album/     db (IndexedDB) · albumStore (albums + photos)
  hooks/         useCamera · useHandTracking · useDrawingEngine · useShootSession · useCollab · useIdentity · useToasts · useHashRoute
  components/
    home/        BoothHome · DoodleBooth · InfoSheet · Curtains
    album/       AlbumPage · AlbumShelf · AlbumDetail · PhotoViewer · NameDialog
    booth/       BoothPage · BoothControls · ShotTiles · PrintOut
    studio/      Stage · GestureCoach · TrackingStatus · SettingsPanel · InvitePanel · JoinDialog · Participants · Dialog · Toasts · StudioMessage
    effects/     Snowfall
    ui/          Buttons · Logo · MainNav
  App.tsx        hash routes: #/, #/booth?room=…, #/album  (#/studio still works; the booth is lazy-loaded)
```

## Privacy

- Video frames go from your camera to MediaPipe inside your browser tab. They are never uploaded, stored or sent to friends.
- In a shared session, only strokes, cursor positions and your chosen name travel, directly between browsers. The signaling server only helps browsers find each other.
- Accounts are optional. If you make one, Supabase stores your email, your name and (with Google) your profile picture link.
- Strips (and doodle versions) are made in your browser. They are kept only if you press **Save to album** (stored in this browser, on this device) or **Download**. Clearing your browser's site data deletes device albums.
- Photos go to your account only when you press **Back up** or **Import**, and stay private (a private bucket; only you can read them). Device copies are kept.
- Sharing is optional: a link shows one album, ends after 1–30 days or when you turn it off, and full-size photos come as 5-minute links. Only a fingerprint of the link is stored.

## Troubleshooting

| Problem | Fix |
| --- | --- |
| "Camera access is blocked" | Click the camera icon in the address bar → Allow, then **Try again**. |
| "A secure connection is needed" | Use `localhost` or an `https://` address. A LAN IP like `http://192.168.x.x` won't work. |
| "Your camera is busy" | Close other apps or tabs using the camera (video calls). |
| Hand not detected | Use good front lighting, keep your whole hand in view, and stand about an arm's length away. |
| Cursor jittery or laggy | Settings → Steadiness: **High** for calmer, **Low** for faster. |
| Slow tracking | Check Settings: "Runs on CPU" means WebGL isn't available; enable hardware acceleration in the browser. |
| Brush won't draw | Only "Point" draws: index finger up, other fingers curled. The gesture coach (bottom-left) lights up when it sees it. |
| Friend can't join | Links work while the host's tab is open. Strict networks may block peer-to-peer; try another network (e.g. a phone hotspot). |

## Roadmap

1. ✅ Foundation and camera tracking
2. ✅ Air drawing engine (+ camera stage, drawing together, snapshots)
3. Christmas brushes and magical effects
4. Christmas card studio
5. Drawing challenges and personal gallery
6. ✅ Albums, accounts, cloud backup, sharing, doodle strips
7. ✅ Testing, optimization and deployment
