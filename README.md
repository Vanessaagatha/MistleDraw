# MistleDraw

**Draw Your Christmas Magic.**

MistleDraw is a Christmas-themed web app where you draw in the air with your hand. Your webcam sees your hand, [MediaPipe Hand Landmarker](https://ai.google.dev/edge/mediapipe/solutions/vision/hand_landmarker) finds its 21 landmarks, and a glowing cursor follows the tip of your index finger. Everything runs locally in the browser: no backend, no account, and no video ever leaves your device.

> **Status: Phase 1 (foundation and camera tracking).** The landing page, studio, webcam, real hand tracking, gesture recognition and the glowing fingertip cursor all work. Ink strokes come in Phase 2.

## Phase 1 features

**Landing page**
- Animated hero with a string of Christmas lights, snowfall, and a fingertip "air-drawing" a tree
- "Start Drawing" button, three-step explanation and gesture guide
- Responsive on desktop and mobile; respects reduced-motion settings

**Drawing studio**
- Large central canvas with a glowing cursor and sparkle trail that follows your index fingertip
- Small live webcam preview with the 21 detected hand points drawn on top
- Tracking status: camera off, waiting for camera, loading, show your hand, tracking (with the recognised gesture), hand lost
- Floating toolbar: ink colour and brush size (drive the cursor now, strokes in Phase 2), camera on/off, preview show/hide
- Settings panel: choose webcam, mirror view, steadiness (smoothing), show/hide hand skeleton, live tracking stats (fps, ms per frame, GPU/CPU)
- Back to home (stops the camera)

**Computer vision**
- Real webcam access with `getUserMedia`
- MediaPipe Hand Landmarker in `VIDEO` mode: GPU (WebGL) first, CPU fallback
- Mirrored (selfie) coordinates, with a "reach margin" so the canvas edges are easy to reach
- One Euro filter smoothing: steady when you move slowly, responsive when you move fast
- Gesture recognition: point, open palm, pinch, fist
- Handles: permission denied, no camera, camera busy, camera unplugged, insecure (non-https) page, unsupported browser, model download failure (with retry), and the hand leaving the frame
- Camera streams always stop on leaving the studio, turning the camera off, or closing the tab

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

## How it works

```
webcam ──getUserMedia──▶ <video> ──every new frame──▶ HandLandmarker.detectForVideo()
                                                         │ 21 landmarks
                                                         ▼
                              gesture classifier + One Euro smoothing (index tip)
                                                         │ written to a ref (no React re-render)
                                                         ▼
                         DrawingCanvas (own animation loop) ── mirror + reach margin ──▶ glowing cursor
```

Gesture detection is kept separate from rendering:
- `src/lib/vision/` is plain TypeScript with no React: the tracker, gestures, filter and coordinate mapping.
- `src/hooks/` holds the camera and tracking lifecycles. Per-frame data lives in refs, and React state changes only when the status or gesture changes.
- `src/components/` holds UI only, and reads the latest hand frame in its own animation loop.

## Project structure

```
scripts/prepare-mediapipe.mjs      copies WASM + downloads the model
src/
  config/        vision.ts (model paths, thresholds, smoothing presets), palette.ts
  lib/vision/    handTracker.ts · gestures.ts · oneEuroFilter.ts · mapping.ts · types.ts
  hooks/         useCamera.ts · useHandTracking.ts · useHashRoute.ts
  components/
    effects/     Snowfall.tsx · ChristmasLights.tsx
    landing/     LandingPage · Hero · AirDrawDemo · HowItWorks
    studio/      StudioPage · DrawingCanvas · CameraPreview · TrackingStatus · Toolbar · SettingsPanel · StudioMessage
    ui/          Buttons · Logo
  App.tsx        landing ↔ studio (hash routes: #/ and #/studio); the studio is lazy-loaded
```

## Privacy

- Video frames go from your camera to MediaPipe inside your browser tab. Nothing is uploaded or stored.
- The only network requests are the app files, the Google Fonts stylesheet, and (only if the local copy is missing) the model file from Google's CDN.

## Troubleshooting

| Problem | Fix |
| --- | --- |
| "Camera access is blocked" | Click the camera icon in the address bar → Allow, then **Try again**. |
| "A secure connection is needed" | Use `localhost` or an `https://` address. A LAN IP like `http://192.168.x.x` won't work. |
| "Your camera is busy" | Close other apps or tabs using the camera (video calls). |
| Hand not detected | Use good front lighting, keep your whole hand in view, and stand about an arm's length away. |
| Cursor jittery or laggy | Settings → Steadiness: **High** for calmer, **Low** for faster. |
| Slow tracking | Check Settings: "Runs on CPU" means WebGL isn't available; enable hardware acceleration in the browser. |

## Roadmap

1. ✅ Foundation and camera tracking
2. Air drawing engine
3. Christmas brushes and magical effects
4. Christmas card studio
5. Drawing challenges and personal gallery
6. Testing, optimization and deployment
