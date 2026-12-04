import { COLORS } from "../../config/palette";
import { withAlpha } from "../drawing/render";
import { canvasToBlob } from "./scene";
import { FRAME_SIZE, thumbnail } from "./strip";

/**
 * The doodle look, made entirely on this device (nothing is sent anywhere):
 *  - `doodleFrame`: a photo becomes a pastel, flat-coloured drawing with ink outlines
 *  - `composeDoodleStrip`: frames on a cranberry strip with hand-drawn stickers (washi tape,
 *    a "merry :3" tag, white die-cut button stickers, bunnies) and a snowman peeking from the bottom.
 *  - `extractFrames`: gets the frames back out of an original strip, so saved photos can get a doodle copy.
 * Deterministic: the same frames always give the same image (so duplicates are still caught).
 * All drawings are original to MistleDraw.
 */

const STRIP_W = 900;
const PAD = 54;
const GAP = 34;
const FW = FRAME_SIZE.width;
const FH = FRAME_SIZE.height;
const FOOTER = 290;

/** Pastel washes, one per frame (frost lilac, mint, butter, blush). */
const TINTS = [COLORS.frost, COLORS.mint, COLORS.goldLight, COLORS.berryLight];

const rgb = (hex: string) => {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255] as const;
};

/** Separable box blur, in place. */
function boxBlur(ch: Float32Array, w: number, h: number, r: number) {
  const tmp = new Float32Array(ch.length);
  const span = 2 * r + 1;
  for (let y = 0; y < h; y++) {
    let sum = 0;
    const row = y * w;
    for (let x = -r; x <= r; x++) sum += ch[row + Math.min(w - 1, Math.max(0, x))];
    for (let x = 0; x < w; x++) {
      tmp[row + x] = sum / span;
      sum += ch[row + Math.min(w - 1, x + r + 1)] - ch[row + Math.max(0, x - r)];
    }
  }
  for (let x = 0; x < w; x++) {
    let sum = 0;
    for (let y = -r; y <= r; y++) sum += tmp[Math.min(h - 1, Math.max(0, y)) * w + x];
    for (let y = 0; y < h; y++) {
      ch[y * w + x] = sum / span;
      sum += tmp[Math.min(h - 1, y + r + 1) * w + x] - tmp[Math.max(0, y - r) * w + x];
    }
  }
}

/** Tuning knobs for the doodle look (exported for tests). */
export const DOODLE = {
  /** Work at this fraction of the frame size (lines get softer when scaled back up). */
  scale: 0.75,
  /** Line sensitivity: smaller = more lines. */
  lineEdge: 2.2,
  /** How quickly a line goes from faint to full ink. */
  lineRamp: 3,
  /** Brightness bands for the flat "cel" shading. */
  bands: 4,
  saturation: 1.35,
};

function blurTwice(ch: Float32Array, w: number, h: number, r: number) {
  boxBlur(ch, w, h, r);
  boxBlur(ch, w, h, r);
}

/** One photo frame → a pastel drawing with ink outlines. */
export function doodleFrame(src: CanvasImageSource, tint: string = TINTS[0]): HTMLCanvasElement {
  const w = Math.round(FW * DOODLE.scale);
  const h = Math.round(FH * DOODLE.scale);
  const work = document.createElement("canvas");
  work.width = w;
  work.height = h;
  const wctx = work.getContext("2d", { willReadFrequently: true })!;
  wctx.drawImage(src, 0, 0, w, h);
  const img = wctx.getImageData(0, 0, w, h);
  const d = img.data;
  const n = w * h;

  const r = new Float32Array(n);
  const g = new Float32Array(n);
  const b = new Float32Array(n);
  const lum = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    r[i] = d[i * 4];
    g[i] = d[i * 4 + 1];
    b[i] = d[i * 4 + 2];
    lum[i] = 0.299 * r[i] + 0.587 * g[i] + 0.114 * b[i];
  }

  // Lines: difference of two blurs of the brightness (a sketch-like edge detector), dark side only.
  const fine = Float32Array.from(lum);
  const wide = Float32Array.from(lum);
  blurTwice(fine, w, h, 1);
  blurTwice(wide, w, h, 3);
  const ink = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const dog = fine[i] - 0.985 * wide[i];
    ink[i] = Math.min(1, Math.max(0, (-dog - DOODLE.lineEdge) / DOODLE.lineRamp));
  }
  // Thicken the lines a little (3×3 max) so they read at strip size; drop specks.
  const thick = new Float32Array(n);
  for (let y = 1; y < h - 1; y++) {
    for (let x = 1; x < w - 1; x++) {
      const i = y * w + x;
      let m = 0;
      let count = 0;
      for (let dy = -1; dy <= 1; dy++)
        for (let dx = -1; dx <= 1; dx++) {
          const v = ink[i + dy * w + dx];
          if (v > m) m = v;
          if (v > 0.3) count++;
        }
      thick[i] = count >= 3 ? m : 0;
    }
  }

  // Colours: smooth, then flat brightness bands with the colour kept, a bit livelier, lifted to pastel.
  for (const ch of [r, g, b]) blurTwice(ch, w, h, 2);
  const [ir, ig, ib] = rgb(COLORS.ink);
  const [tr, tg, tb] = rgb(tint);
  const bands = DOODLE.bands;
  for (let i = 0; i < n; i++) {
    const l = 0.299 * r[i] + 0.587 * g[i] + 0.114 * b[i];
    // soft-edged bands: flat inside, a short blend at each step
    const x = (l / 255) * bands;
    const k = Math.floor(x);
    const f = x - k;
    const step = k + Math.min(1, Math.max(0, (f - 0.42) / 0.16));
    const lq = Math.min(255, (step / bands) * 255 * 0.82 + 255 * 0.2);
    const s = DOODLE.saturation;
    let cr = lq + (r[i] - l) * s;
    let cg = lq + (g[i] - l) * s;
    let cb = lq + (b[i] - l) * s;
    // light areas (walls, sky) get this frame's pastel wash, like painted paper
    const wash = 0.08 + 0.32 * Math.min(1, Math.max(0, (l - 130) / 100));
    cr = cr * (1 - wash) + tr * wash;
    cg = cg * (1 - wash) + tg * wash;
    cb = cb * (1 - wash) + tb * wash;
    const a = thick[i];
    d[i * 4] = cr + (ir - cr) * a;
    d[i * 4 + 1] = cg + (ig - cg) * a;
    d[i * 4 + 2] = cb + (ib - cb) * a;
    d[i * 4 + 3] = 255;
  }
  wctx.putImageData(img, 0, 0);

  const out = document.createElement("canvas");
  out.width = FW;
  out.height = FH;
  const octx = out.getContext("2d")!;
  octx.imageSmoothingQuality = "high";
  octx.drawImage(work, 0, 0, FW, FH);
  return out;
}

// ---------------------------------------------------------------- stickers (original drawings)

type Ctx = CanvasRenderingContext2D;

/**
 * White die-cut sticker: a wide white border, a white body, a bold ink line and, if given,
 * a coloured stitched line just inside (the shape again, a little smaller, around x,y).
 */
function sticker(ctx: Ctx, path: () => void, accent?: { color: string; x: number; y: number }) {
  ctx.save();
  ctx.lineJoin = "round";
  ctx.lineCap = "round";
  path();
  ctx.lineWidth = 20;
  ctx.strokeStyle = COLORS.snow;
  ctx.stroke();
  ctx.fillStyle = COLORS.snow;
  ctx.fill();
  ctx.lineWidth = 5;
  ctx.strokeStyle = COLORS.ink;
  ctx.stroke();
  if (accent) {
    const k = 0.74;
    ctx.translate(accent.x, accent.y);
    ctx.scale(k, k);
    ctx.translate(-accent.x, -accent.y);
    path();
    ctx.setLineDash([10 / k, 8 / k]);
    ctx.lineWidth = 5 / k;
    ctx.strokeStyle = accent.color;
    ctx.stroke();
  }
  ctx.restore();
}

function buttonHoles(ctx: Ctx, x: number, y: number, gap: number, color: string) {
  ctx.fillStyle = color;
  for (const [dx, dy] of [
    [-1, -1],
    [1, -1],
    [-1, 1],
    [1, 1],
  ]) {
    ctx.beginPath();
    ctx.arc(x + dx * gap, y + dy * gap, gap * 0.55, 0, Math.PI * 2);
    ctx.fill();
  }
}

function tape(ctx: Ctx, x: number, y: number, w: number, h: number, angle: number) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.fillStyle = withAlpha(COLORS.snow, 0.92);
  ctx.beginPath();
  // torn ends
  ctx.moveTo(-w / 2, -h / 2);
  for (let i = 0; i <= 6; i++) ctx.lineTo(-w / 2 + (i % 2 ? 5 : 0), -h / 2 + (h * i) / 6);
  ctx.lineTo(w / 2, h / 2);
  for (let i = 6; i >= 0; i--) ctx.lineTo(w / 2 - (i % 2 ? 5 : 0), -h / 2 + (h * i) / 6);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = withAlpha(COLORS.berryLight, 0.8);
  ctx.lineWidth = 5;
  for (let sx = -w / 2 + 14; sx < w / 2; sx += 18) {
    ctx.beginPath();
    ctx.moveTo(sx, -h / 2 + 3);
    ctx.lineTo(sx + 8, h / 2 - 3);
    ctx.stroke();
  }
  ctx.restore();
}

function tag(ctx: Ctx, x: number, y: number, text: string) {
  ctx.save();
  ctx.font = '700 48px Caveat, "Comic Sans MS", cursive';
  const w = ctx.measureText(text).width + 28;
  const h = 60;
  ctx.lineJoin = "round";
  ctx.beginPath();
  ctx.roundRect(x - w, y, w, h, 10);
  ctx.moveTo(x - 30, y + h);
  ctx.lineTo(x - 12, y + h + 16);
  ctx.lineTo(x - 14, y + h);
  ctx.strokeStyle = COLORS.snow;
  ctx.lineWidth = 18;
  ctx.stroke();
  ctx.fillStyle = COLORS.snow;
  ctx.fill();
  ctx.strokeStyle = COLORS.ink;
  ctx.lineWidth = 5;
  ctx.stroke();
  ctx.fillStyle = COLORS.berryDeep;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(text, x - w / 2, y + h / 2 + 2);
  ctx.restore();
}

function starButton(ctx: Ctx, x: number, y: number, r: number) {
  sticker(
    ctx,
    () => {
      ctx.beginPath();
      for (let i = 0; i < 10; i++) {
        const a = -Math.PI / 2 + 0.2 + (i * Math.PI) / 5;
        const rr = i % 2 === 0 ? r : r * 0.55;
        ctx[i ? "lineTo" : "moveTo"](x + rr * Math.cos(a), y + rr * Math.sin(a));
      }
      ctx.closePath();
    },
    { color: COLORS.gold, x, y },
  );
  buttonHoles(ctx, x, y + 2, r * 0.13, COLORS.gold);
}

function heartButton(ctx: Ctx, x: number, y: number, s: number) {
  sticker(
    ctx,
    () => {
      ctx.beginPath();
      ctx.moveTo(x, y + s * 0.9);
      ctx.bezierCurveTo(x - s * 1.3, y + s * 0.1, x - s * 0.8, y - s * 0.9, x, y - s * 0.3);
      ctx.bezierCurveTo(x + s * 0.8, y - s * 0.9, x + s * 1.3, y + s * 0.1, x, y + s * 0.9);
      ctx.closePath();
    },
    { color: COLORS.berry, x, y: y + s * 0.15 },
  );
  buttonHoles(ctx, x, y + s * 0.05, s * 0.15, COLORS.berry);
}

function cloverButton(ctx: Ctx, x: number, y: number, s: number) {
  sticker(
    ctx,
    () => {
      ctx.beginPath();
      for (const [dx, dy] of [
        [0, -1],
        [1, 0],
        [0, 1],
        [-1, 0],
      ]) {
        ctx.moveTo(x + dx * s * 0.55 + s * 0.5, y + dy * s * 0.55);
        ctx.arc(x + dx * s * 0.55, y + dy * s * 0.55, s * 0.5, 0, Math.PI * 2);
      }
    },
    { color: COLORS.leaf, x, y },
  );
  buttonHoles(ctx, x, y, s * 0.16, COLORS.leaf);
}

/** A round little bunny face with headphones of holly: the booth's mascot friend. */
function bunny(ctx: Ctx, x: number, y: number, s: number) {
  sticker(
    ctx,
    () => {
      ctx.beginPath();
      ctx.ellipse(x - s * 0.32, y - s * 0.9, s * 0.2, s * 0.5, -0.15, 0, Math.PI * 2);
      ctx.moveTo(x + s * 0.52, y - s * 0.9);
      ctx.ellipse(x + s * 0.32, y - s * 0.9, s * 0.2, s * 0.5, 0.15, 0, Math.PI * 2);
      ctx.moveTo(x + s, y);
      ctx.ellipse(x, y, s, s * 0.78, 0, 0, Math.PI * 2);
    },
  );
  ctx.save();
  ctx.fillStyle = COLORS.ink;
  for (const dx of [-0.36, 0.36]) {
    ctx.beginPath();
    ctx.arc(x + dx * s, y - s * 0.05, s * 0.09, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = withAlpha(COLORS.berryLight, 0.55);
  for (const dx of [-0.58, 0.58]) {
    ctx.beginPath();
    ctx.ellipse(x + dx * s, y + s * 0.2, s * 0.15, s * 0.09, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.strokeStyle = COLORS.ink;
  ctx.lineWidth = 3.5;
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.arc(x - s * 0.08, y + s * 0.12, s * 0.08, 0.2, Math.PI - 0.2);
  ctx.arc(x + s * 0.08, y + s * 0.12, s * 0.08, 0.2, Math.PI - 0.2);
  ctx.stroke();
  // a tiny holly sprig between the ears
  ctx.fillStyle = COLORS.leaf;
  for (const a of [-0.6, 0.6]) {
    ctx.beginPath();
    ctx.ellipse(x + Math.sin(a) * s * 0.22, y - s * 0.72, s * 0.17, s * 0.08, a, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }
  ctx.fillStyle = COLORS.berry;
  ctx.beginPath();
  ctx.arc(x, y - s * 0.74, s * 0.08, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}

/** The snowman peeking up from the bottom of the strip, holly on its head. */
function snowman(ctx: Ctx, cx: number, bottom: number, r: number) {
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 0, STRIP_W, bottom);
  ctx.clip();
  const cy = bottom + r * 0.25;
  ctx.fillStyle = COLORS.snow;
  ctx.strokeStyle = COLORS.ink;
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.arc(cx, cy, r, Math.PI, 0);
  ctx.fill();
  ctx.stroke();
  // holly
  ctx.lineWidth = 3.5;
  ctx.fillStyle = COLORS.leaf;
  for (const a of [-0.7, 0.7]) {
    ctx.beginPath();
    ctx.ellipse(cx + Math.sin(a) * r * 0.26, cy - r * 0.98, r * 0.22, r * 0.1, a, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }
  ctx.fillStyle = COLORS.berry;
  ctx.beginPath();
  ctx.arc(cx, cy - r * 1.02, r * 0.09, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  // face: dot eyes, carrot nose, ":3" mouth, cheeks
  ctx.fillStyle = COLORS.ink;
  for (const dx of [-0.3, 0.3]) {
    ctx.beginPath();
    ctx.arc(cx + dx * r, cy - r * 0.5, r * 0.06, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = COLORS.gold;
  ctx.beginPath();
  ctx.moveTo(cx - r * 0.06, cy - r * 0.38);
  ctx.lineTo(cx + r * 0.3, cy - r * 0.32);
  ctx.lineTo(cx - r * 0.04, cy - r * 0.26);
  ctx.closePath();
  ctx.fill();
  ctx.lineWidth = 3;
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(cx - r * 0.07, cy - r * 0.16, r * 0.07, 0.2, Math.PI - 0.2);
  ctx.arc(cx + r * 0.07, cy - r * 0.16, r * 0.07, 0.2, Math.PI - 0.2);
  ctx.stroke();
  ctx.fillStyle = withAlpha(COLORS.berryLight, 0.5);
  for (const dx of [-0.5, 0.5]) {
    ctx.beginPath();
    ctx.ellipse(cx + dx * r, cy - r * 0.3, r * 0.11, r * 0.06, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

/** Line doodles on the red: a little camera and a heart. */
function lineDoodles(ctx: Ctx, y: number) {
  ctx.save();
  ctx.strokeStyle = COLORS.paperLight;
  ctx.lineWidth = 4;
  ctx.lineJoin = "round";
  ctx.lineCap = "round";
  // camera
  ctx.beginPath();
  ctx.roundRect(PAD + 30, y, 92, 64, 10);
  ctx.moveTo(PAD + 52, y);
  ctx.lineTo(PAD + 60, y - 12);
  ctx.lineTo(PAD + 84, y - 12);
  ctx.lineTo(PAD + 92, y);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(PAD + 76, y + 33, 17, 0, Math.PI * 2);
  ctx.stroke();
  // heart on a squiggle
  const hx = STRIP_W - PAD - 70;
  ctx.beginPath();
  ctx.moveTo(hx, y + 28);
  ctx.bezierCurveTo(hx - 26, y + 8, hx - 14, y - 12, hx, y + 2);
  ctx.bezierCurveTo(hx + 14, y - 12, hx + 26, y + 8, hx, y + 28);
  ctx.moveTo(hx, y + 30);
  ctx.bezierCurveTo(hx - 10, y + 50, hx + 14, y + 60, hx + 4, y + 80);
  ctx.stroke();
  ctx.restore();
}

// ---------------------------------------------------------------- strips

const frameY = (i: number) => PAD + i * (FH + GAP);

/** Doodle strip: pastel doodled frames on cranberry, stickers, and a peeking snowman. */
export function composeDoodleStrip(frames: CanvasImageSource[], date = new Date()): HTMLCanvasElement {
  const n = frames.length;
  const h = PAD + n * FH + (n - 1) * GAP + FOOTER;
  const canvas = document.createElement("canvas");
  canvas.width = STRIP_W;
  canvas.height = h;
  const ctx = canvas.getContext("2d")!;

  ctx.fillStyle = COLORS.berry;
  ctx.fillRect(0, 0, STRIP_W, h);
  // faint polka dots
  ctx.fillStyle = withAlpha(COLORS.berryDeep, 0.35);
  for (let y = 18; y < h; y += 36) for (let x = (y / 36) % 2 ? 18 : 36; x < STRIP_W; x += 36) {
    ctx.beginPath();
    ctx.arc(x, y, 3, 0, Math.PI * 2);
    ctx.fill();
  }

  frames.forEach((f, i) => {
    const y = frameY(i);
    ctx.drawImage(doodleFrame(f, TINTS[i % TINTS.length]), PAD, y, FW, FH);
    ctx.strokeStyle = COLORS.ink;
    ctx.lineWidth = 5;
    ctx.strokeRect(PAD, y, FW, FH);
  });

  const last = n - 1;
  const mid = Math.min(1, last);
  tape(ctx, PAD + 44, frameY(0) + 8, 150, 44, -0.62);
  tag(ctx, PAD + FW - 18, frameY(0) + 22, "merry :3");
  starButton(ctx, PAD + FW - 8, frameY(mid) + FH * 0.42, 60);
  bunny(ctx, PAD + 14, n > 2 ? frameY(2) - GAP / 2 : frameY(mid) + FH * 0.8, 60);
  cloverButton(ctx, PAD + FW - 58, frameY(last) - GAP / 2, 50);
  heartButton(ctx, PAD + 4, frameY(last) + FH * 0.3, 46);
  bunny(ctx, PAD + FW - 52, frameY(last) + FH - 24, 54);

  // Footer: line doodles, name and date, the snowman peeking up.
  const fy = frameY(last) + FH;
  lineDoodles(ctx, fy + 60);
  ctx.fillStyle = COLORS.paperLight;
  ctx.textAlign = "center";
  ctx.textBaseline = "top";
  ctx.font = '700 46px Caveat, "Comic Sans MS", cursive';
  ctx.fillText("MistleDraw", STRIP_W / 2, fy + 26);
  ctx.font = '500 24px Fredoka, system-ui, sans-serif';
  ctx.fillText(date.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" }), STRIP_W / 2, fy + 78);
  snowman(ctx, STRIP_W / 2, h, 150);
  return canvas;
}

/** True when an image has the layout of an original MistleDraw strip (so its frames can be found). */
export function isOriginalStripSize(width: number, height: number, shots: number) {
  return width === STRIP_W && height === PAD + shots * FH + (shots - 1) * GAP + 230;
}

/** The frames of an original strip (same layout as `composeStrip`), inside their ink border. */
export function extractFrames(strip: CanvasImageSource, shots: number): HTMLCanvasElement[] {
  const inset = 3;
  return Array.from({ length: shots }, (_, i) => {
    const c = document.createElement("canvas");
    c.width = FW;
    c.height = FH;
    c.getContext("2d")!.drawImage(strip, PAD + inset, frameY(i) + inset, FW - inset * 2, FH - inset * 2, 0, 0, FW, FH);
    return c;
  });
}

/** A doodle version of a saved original strip (JPEG), made on this device. */
export async function doodleFromStrip(blob: Blob, shots: number): Promise<{ blob: Blob; thumb: string; width: number; height: number }> {
  const bitmap = await createImageBitmap(blob);
  try {
    const strip = composeDoodleStrip(extractFrames(bitmap, shots));
    const out = await canvasToBlob(strip, "image/jpeg", 0.9);
    return { blob: out, thumb: thumbnail(strip, 180), width: strip.width, height: strip.height };
  } finally {
    bitmap.close();
  }
}
