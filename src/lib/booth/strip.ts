import { COLORS } from "../../config/palette";
import { withAlpha } from "../drawing/render";
/** Classic photobooth strip: frames stacked on warm paper, with a festive footer. */
export const FRAME_ASPECT = 4 / 3;

const STRIP_W = 900;
const PAD = 54;
const GAP = 34;
const FRAME_W = STRIP_W - PAD * 2;
const FRAME_H = Math.round(FRAME_W / FRAME_ASPECT);
const FOOTER = 230;

export const FRAME_SIZE = { width: FRAME_W, height: FRAME_H };

function star(ctx: CanvasRenderingContext2D, x: number, y: number, r: number) {
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    const rr = i % 2 === 0 ? r : r * 0.45;
    ctx[i ? "lineTo" : "moveTo"](x + rr * Math.cos(a), y + rr * Math.sin(a));
  }
  ctx.closePath();
}

/** Stacks the frames into one tall strip canvas. */
export function composeStrip(frames: HTMLCanvasElement[], date = new Date()): HTMLCanvasElement {
  const h = PAD + frames.length * FRAME_H + (frames.length - 1) * GAP + FOOTER;
  const canvas = document.createElement("canvas");
  canvas.width = STRIP_W;
  canvas.height = h;
  const ctx = canvas.getContext("2d")!;

  // Paper with a faint candy-cane edge
  ctx.fillStyle = COLORS.paperLight;
  ctx.fillRect(0, 0, STRIP_W, h);
  ctx.fillStyle = withAlpha(COLORS.berry, 0.12);
  for (let y = -STRIP_W; y < h; y += 44) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(18, y - 18);
    ctx.lineTo(18, y + 4);
    ctx.lineTo(0, y + 22);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(STRIP_W, y);
    ctx.lineTo(STRIP_W - 18, y - 18);
    ctx.lineTo(STRIP_W - 18, y + 4);
    ctx.lineTo(STRIP_W, y + 22);
    ctx.fill();
  }

  frames.forEach((f, i) => {
    const y = PAD + i * (FRAME_H + GAP);
    ctx.drawImage(f, PAD, y, FRAME_W, FRAME_H);
    ctx.strokeStyle = COLORS.ink;
    ctx.lineWidth = 4;
    ctx.strokeRect(PAD, y, FRAME_W, FRAME_H);
  });

  // Footer: name, date, a little holly
  const fy = h - FOOTER + 40;
  ctx.fillStyle = COLORS.ink;
  ctx.textAlign = "center";
  ctx.textBaseline = "top";
  ctx.font = '600 72px Caveat, "Comic Sans MS", cursive';
  ctx.fillText("MistleDraw", STRIP_W / 2, fy);
  ctx.font = '500 30px Fredoka, system-ui, sans-serif';
  ctx.fillStyle = COLORS.berry;
  const stamp = date.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
  ctx.fillText(`✦ ${stamp} ✦`, STRIP_W / 2, fy + 90);
  ctx.lineWidth = 3;
  for (const [x, r] of [
    [PAD + 40, 18],
    [STRIP_W - PAD - 40, 18],
  ] as const) {
    star(ctx, x, fy + 46, r);
    ctx.fillStyle = COLORS.gold;
    ctx.fill();
    ctx.strokeStyle = COLORS.ink;
    ctx.stroke();
  }
  return canvas;
}

/** A small preview of the strip for the "featured strips" window (kept in localStorage). */
export function thumbnail(strip: HTMLCanvasElement, width = 90): string {
  const c = document.createElement("canvas");
  c.width = width;
  c.height = Math.round((strip.height / strip.width) * width);
  c.getContext("2d")!.drawImage(strip, 0, 0, c.width, c.height);
  return c.toDataURL("image/jpeg", 0.7);
}
