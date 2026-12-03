# MistleDraw

**Draw Your Christmas Magic.**

MistleDraw is a Christmas-themed web app where you draw in the air with your hand. Your webcam sees your hand, [MediaPipe Hand Landmarker](https://ai.google.dev/edge/mediapipe/solutions/vision/hand_landmarker) finds its 21 landmarks, and a glowing cursor follows the tip of your index finger. Everything runs locally in the browser: no backend, no account, and no video ever leaves your device.

> **Status: Phase 2.** Hand tracking, air drawing that stays, your camera as the canvas, live drawing with friends, and photo snapshots all work. Next: Christmas brushes and magical effects (Phase 3).

## Features

**Draw in the air**
- ☝️ **Point** (index finger up) to draw; ✋ **open your hand** (or any other pose) to lift the brush
- Strokes stay: glowing light trails with a bright core, smoothed with curves
- **Your camera is the stage:** you see yourself full-screen (mirrored) and draw around yourself. Ink sits exactly where your fingertip is on screen.
- Ink colours, brush size, **undo** (button or Ctrl/Cmd+Z), **clear** (with confirmation)
- **Snapshot:** 3-2-1 countdown, flash, and a JPEG of you plus your drawing, signed "✦ MistleDraw"
- A live gesture coach shows what the camera sees; hints help you get started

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

**Landing page**
- Animated hero (Christmas lights, snowfall, an air-drawn tree), how it works, gestures, sharing features; responsive, reduced-motion aware

## Requirements

- **Node.js 20.19+ or 22.12+** (required by Vite 8)
- A modern browser: Chrome, Edge, Firefox or Safari (desktop or mobile)
- A webcam, and the page served over **https** or **localhost** (browsers block cameras elsewhere)

## Getting started

```bash
npm install
npm run dev
```

Open the URL Vite prints (usually http://localhost:5173), click **Start Drawing**, and allow the camera.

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

## Deploy to Vercel

1. Push this folder to a GitHub repository.
2. In Vercel, click **Add New → Project** and import the repository. Vercel detects Vite automatically:
   - Build command: `npm run build`
   - Output directory: `dist`
3. Deploy. The build step downloads the model, so the deployed site serves everything from its own domain.

No environment variables are needed. Vercel serves over https, so the camera works.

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
  config/        vision.ts, palette.ts
  lib/vision/    handTracker · gestures · oneEuroFilter · types
  lib/drawing/   types · strokeStore · penEngine · geometry · render · snapshot
  lib/collab/    protocol · room · errors
  hooks/         useCamera · useHandTracking · useDrawingEngine · useCollab · useIdentity · useToasts · useHashRoute
  components/
    effects/     Snowfall · ChristmasLights
    landing/     LandingPage · Hero · AirDrawDemo · HowItWorks
    studio/      StudioPage · Stage · Toolbar · GestureCoach · TrackingStatus · SettingsPanel ·
                 InvitePanel · JoinDialog · Participants · Dialog · Toasts · StudioMessage
    ui/          Buttons · Logo
  App.tsx        hash routes: #/ and #/studio?room=…  (the studio is lazy-loaded)
```

## Privacy

- Video frames go from your camera to MediaPipe inside your browser tab. They are never uploaded, stored or sent to friends.
- In a shared session, only strokes, cursor positions and your chosen name travel, directly between browsers. The signaling server only helps browsers find each other.
- Photos are created in your browser and saved to your own downloads.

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
6. Testing, optimization and deployment
