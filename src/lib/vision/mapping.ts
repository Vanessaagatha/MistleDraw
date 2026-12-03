import type { Point } from "./types";

/**
 * Maps a normalized camera-space point (0..1) to canvas pixels.
 * - mirror: flips horizontally so moving your hand right moves the cursor right (selfie view).
 * - margin: the outer part of the camera frame maps beyond the canvas, so the
 *   edges of the canvas are easy to reach without leaving the camera's view.
 */
export function toCanvasPoint(
  p: Point,
  width: number,
  height: number,
  mirror: boolean,
  margin: { x: number; y: number },
): Point & { inside: boolean } {
  const nx = mirror ? 1 - p.x : p.x;
  const ux = (nx - margin.x) / (1 - 2 * margin.x);
  const uy = (p.y - margin.y) / (1 - 2 * margin.y);
  const inside = ux >= 0 && ux <= 1 && uy >= 0 && uy <= 1;
  return {
    x: Math.min(Math.max(ux, 0), 1) * width,
    y: Math.min(Math.max(uy, 0), 1) * height,
    inside,
  };
}
