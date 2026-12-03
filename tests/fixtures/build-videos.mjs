// Builds the fake-webcam videos the end-to-end tests feed to Chromium
// (--use-file-for-fake-video-capture). Frames are rendered from MediaPipe's own
// hand test photos, so hand tracking runs for real. Output is git-ignored.
//   node tests/fixtures/build-videos.mjs
import { chromium } from "@playwright/test";
import { existsSync } from "node:fs";
import { mkdir, open, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const dir = join(dirname(fileURLToPath(import.meta.url)), "video");
const W = 640;
const H = 480;
const FPS = 30;
const PHOTOS = {
  point: "https://storage.googleapis.com/mediapipe-assets/pointing_up.jpg",
  victory: "https://storage.googleapis.com/mediapipe-assets/victory.jpg",
};

// Timelines: where the photo sits (x, y in px) and which pose, per point in time.
const VIDEOS = {
  // 6 s: a pointing hand sweeps right then back (cursor/mirroring tests).
  "hand.y4m": { seconds: 6, at: (t) => ({ img: "point", x: 40 + (320 * (1 - Math.cos((2 * Math.PI * t) / 6))) / 2, y: 40 }) },
  // 7 s: draw → lift (✌️) → draw → lift (drawing, strips, collaboration tests).
  "draw.y4m": {
    seconds: 7,
    at: (t) =>
      t < 2.5
        ? { img: "point", x: 40 + 200 * (t / 2.5), y: 40 }
        : t < 3.5
          ? { img: "victory", x: 240, y: 40 }
          : t < 6
            ? { img: "point", x: 240 - 160 * ((t - 3.5) / 2.5), y: 40 + 30 * Math.sin(((t - 3.5) / 2.5) * Math.PI) }
            : { img: "victory", x: 80, y: 40 },
  },
};

async function photoDataUrl(name, url) {
  const cache = join(dir, `${name}.jpg`);
  if (!existsSync(cache)) {
    const res = await fetch(url);
    if (!res.ok) throw new Error(`Download failed: ${url} (${res.status})`);
    await writeFile(cache, Buffer.from(await res.arrayBuffer()));
  }
  const { readFile } = await import("node:fs/promises");
  return `data:image/jpeg;base64,${(await readFile(cache)).toString("base64")}`;
}

await mkdir(dir, { recursive: true });
const missing = Object.keys(VIDEOS).filter((f) => !existsSync(join(dir, f)));
if (missing.length === 0) {
  console.log("[videos] fake webcam videos already built");
  process.exit(0);
}

const images = {};
for (const [k, url] of Object.entries(PHOTOS)) images[k] = await photoDataUrl(k, url);

const browser = await chromium.launch();
const page = await browser.newPage();
await page.setContent("<canvas></canvas>");
await page.evaluate(
  async ({ images, W, H }) => {
    const c = document.querySelector("canvas");
    c.width = W;
    c.height = H;
    window.__imgs = {};
    for (const [k, src] of Object.entries(images)) {
      const im = new Image();
      im.src = src;
      await im.decode();
      window.__imgs[k] = im;
    }
    // Renders one frame and returns it as base64 YUV 4:2:0 (I420).
    window.__frame = (img, x, y) => {
      const ctx = c.getContext("2d");
      ctx.fillStyle = "rgb(58,74,64)";
      ctx.fillRect(0, 0, W, H);
      const im = window.__imgs[img];
      const h = 400;
      const w = Math.round((im.width * h) / im.height);
      ctx.drawImage(im, Math.round(x), Math.round(y), w, h);
      const d = ctx.getImageData(0, 0, W, H).data;
      const out = new Uint8Array(W * H * 1.5);
      const U = W * H;
      const V = U + U / 4;
      for (let j = 0; j < H; j++)
        for (let i = 0; i < W; i++) {
          const p = (j * W + i) * 4;
          out[j * W + i] = Math.round(0.299 * d[p] + 0.587 * d[p + 1] + 0.114 * d[p + 2]);
        }
      for (let j = 0; j < H; j += 2)
        for (let i = 0; i < W; i += 2) {
          const p = (j * W + i) * 4;
          const r = d[p], g = d[p + 1], b = d[p + 2];
          const k = (j / 2) * (W / 2) + i / 2;
          out[U + k] = Math.max(0, Math.min(255, Math.round(-0.169 * r - 0.331 * g + 0.5 * b + 128)));
          out[V + k] = Math.max(0, Math.min(255, Math.round(0.5 * r - 0.419 * g - 0.081 * b + 128)));
        }
      let s = "";
      for (let i = 0; i < out.length; i += 0x8000) s += String.fromCharCode.apply(null, out.subarray(i, i + 0x8000));
      return btoa(s);
    };
  },
  { images, W, H },
);

for (const file of missing) {
  const { seconds, at } = VIDEOS[file];
  const fh = await open(join(dir, file), "w");
  await fh.write(`YUV4MPEG2 W${W} H${H} F${FPS}:1 Ip A1:1 C420jpeg\n`);
  for (let i = 0; i < seconds * FPS; i++) {
    const f = at(i / FPS);
    const b64 = await page.evaluate(([img, x, y]) => window.__frame(img, x, y), [f.img, f.x, f.y]);
    await fh.write("FRAME\n");
    await fh.write(Buffer.from(b64, "base64"));
  }
  await fh.close();
  console.log(`[videos] built ${file}`);
}
await browser.close();
