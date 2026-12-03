/**
 * The camera fills the stage with `object-fit: cover`. These helpers convert between
 * selfie-space (u, v in 0..1 of the mirrored camera image) and stage pixels, using the
 * same crop — so ink sits exactly where your finger is on screen.
 */
export interface CoverTransform {
  scale: number;
  ox: number;
  oy: number;
  vw: number;
  vh: number;
}

export function coverTransform(videoW: number, videoH: number, stageW: number, stageH: number): CoverTransform {
  const vw = videoW || 16;
  const vh = videoH || 9;
  const scale = Math.max(stageW / vw, stageH / vh);
  return { scale, ox: (stageW - vw * scale) / 2, oy: (stageH - vh * scale) / 2, vw, vh };
}

/** Selfie-space → stage pixels. `mirror=false` shows the un-mirrored camera, so u flips. */
export function toStage(t: CoverTransform, u: number, v: number, mirror: boolean) {
  const uu = mirror ? u : 1 - u;
  return { x: t.ox + uu * t.vw * t.scale, y: t.oy + v * t.vh * t.scale };
}

/** Raw MediaPipe camera x (un-mirrored) → selfie-space u. */
export function cameraToSelfie(x: number) {
  return 1 - x;
}
