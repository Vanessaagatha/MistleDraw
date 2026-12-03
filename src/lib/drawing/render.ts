import { toStage, type CoverTransform } from "./geometry";
import { SIZE_REFERENCE_HEIGHT, type Stroke } from "./types";

export function withAlpha(hex: string, a: number) {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${Math.max(0, Math.min(1, a))})`;
}

/** Mix a colour towards white — the hot core of a light trail. */
function lighten(hex: string, amount: number) {
  const n = parseInt(hex.slice(1), 16);
  const mix = (c: number) => Math.round(c + (255 - c) * amount);
  return `rgb(${mix((n >> 16) & 255)}, ${mix((n >> 8) & 255)}, ${mix(n & 255)})`;
}

function tracePath(ctx: CanvasRenderingContext2D, pts: { x: number; y: number }[]) {
  ctx.beginPath();
  ctx.moveTo(pts[0].x, pts[0].y);
  if (pts.length === 1) {
    ctx.lineTo(pts[0].x + 0.01, pts[0].y);
    return;
  }
  // Quadratic curves through midpoints: smooth, no corners.
  for (let i = 1; i < pts.length - 1; i++) {
    const mx = (pts[i].x + pts[i + 1].x) / 2;
    const my = (pts[i].y + pts[i + 1].y) / 2;
    ctx.quadraticCurveTo(pts[i].x, pts[i].y, mx, my);
  }
  const last = pts[pts.length - 1];
  ctx.lineTo(last.x, last.y);
}

/** Draws one stroke as a glowing light trail (outer glow + bright core). */
export function drawStroke(ctx: CanvasRenderingContext2D, s: Stroke, t: CoverTransform, mirror: boolean, stageH: number) {
  if (s.points.length < 2) return;
  const pts: { x: number; y: number }[] = [];
  for (let i = 0; i < s.points.length; i += 2) pts.push(toStage(t, s.points[i], s.points[i + 1], mirror));
  const width = Math.max(1.5, (s.size * stageH) / SIZE_REFERENCE_HEIGHT);

  ctx.save();
  ctx.lineCap = "round";
  ctx.lineJoin = "round";

  tracePath(ctx, pts);
  ctx.strokeStyle = withAlpha(s.color, 0.9);
  ctx.lineWidth = width;
  ctx.shadowColor = s.color;
  ctx.shadowBlur = width * 1.4;
  ctx.stroke();

  ctx.shadowBlur = 0;
  ctx.strokeStyle = lighten(s.color, 0.65);
  ctx.lineWidth = Math.max(1, width * 0.34);
  ctx.stroke();
  ctx.restore();
}
