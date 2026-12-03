import { COLORS } from "../../config/palette";
import { coverTransform } from "../drawing/geometry";
import { drawStroke } from "../drawing/render";
import type { Stroke } from "../drawing/types";

/**
 * Paints the booth scene into any canvas size: the (mirrored) camera frame, cropped
 * like the on-screen frame, with every stroke on top. Used for each strip frame.
 */
export function renderScene(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  { video, cameraActive, strokes, mirror }: { video: HTMLVideoElement | null; cameraActive: boolean; strokes: Stroke[]; mirror: boolean },
) {
  ctx.fillStyle = COLORS.forestLight;
  ctx.fillRect(0, 0, w, h);
  const vw = video?.videoWidth || 16;
  const vh = video?.videoHeight || 9;
  const t = coverTransform(vw, vh, w, h);
  if (video && cameraActive && video.videoWidth > 0) {
    ctx.save();
    if (mirror) {
      ctx.translate(w, 0);
      ctx.scale(-1, 1);
    }
    ctx.drawImage(video, t.ox, t.oy, vw * t.scale, vh * t.scale);
    ctx.restore();
  }
  for (const s of strokes) drawStroke(ctx, s, t, mirror, h);
}

export function canvasToBlob(canvas: HTMLCanvasElement, type = "image/jpeg", quality = 0.92): Promise<Blob> {
  return new Promise((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("Export failed"))), type, quality));
}

export function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}
