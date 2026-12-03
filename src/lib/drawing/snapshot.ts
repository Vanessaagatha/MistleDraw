import { coverTransform } from "./geometry";
import { drawStroke } from "./render";
import type { Stroke } from "./types";

/**
 * Renders a photo of the current scene — the (mirrored) camera frame with every stroke on top,
 * plus a small MistleDraw signature — at up to 2× the stage resolution.
 */
export async function captureSnapshot({
  video,
  cameraActive,
  strokes,
  mirror,
  stageWidth,
  stageHeight,
}: {
  video: HTMLVideoElement | null;
  cameraActive: boolean;
  strokes: Stroke[];
  mirror: boolean;
  stageWidth: number;
  stageHeight: number;
}): Promise<Blob> {
  const scale = Math.min(2, 2560 / stageWidth);
  const w = Math.round(stageWidth * scale);
  const h = Math.round(stageHeight * scale);
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d")!;

  ctx.fillStyle = "#09241B";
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
    // The same gentle grade as the live stage.
    const g = ctx.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.35, w / 2, h / 2, Math.max(w, h) * 0.75);
    g.addColorStop(0, "rgba(9,36,27,0)");
    g.addColorStop(1, "rgba(5,23,17,0.55)");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
  }

  for (const s of strokes) drawStroke(ctx, s, t, mirror, h);

  // Signature
  const fs = Math.round(h * 0.032);
  ctx.font = `italic 600 ${fs}px "Cormorant Garamond", Georgia, serif`;
  ctx.textAlign = "right";
  ctx.textBaseline = "bottom";
  ctx.shadowColor = "rgba(0,0,0,0.6)";
  ctx.shadowBlur = fs * 0.4;
  ctx.fillStyle = "#DDBB79";
  ctx.fillText("✦ MistleDraw", w - fs, h - fs * 0.8);

  // JPEG keeps a camera photo small enough to share on chat apps (PNG would be several MB).
  return new Promise((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("Snapshot failed"))), "image/jpeg", 0.92),
  );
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
