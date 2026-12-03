/**
 * Strokes live in "selfie space": normalized coordinates of the MIRRORED camera image
 * (u = 0 left edge as you see yourself, v = 0 top). The same stroke therefore sits on
 * the same spot of the camera picture on every screen size — and on every collaborator's screen.
 */
export interface Stroke {
  id: string;
  author: string;
  color: string;
  /** Brush width in px at a 900px-tall stage; scaled to the actual stage when drawn. */
  size: number;
  /** Flat list [u0, v0, u1, v1, …] */
  points: number[];
  done: boolean;
}

export type DrawOp =
  | { type: "start"; id: string; author: string; color: string; size: number; u: number; v: number }
  | { type: "append"; id: string; points: number[] }
  | { type: "end"; id: string }
  | { type: "remove"; id: string }
  | { type: "clear" };

/** Reference stage height for brush sizes. */
export const SIZE_REFERENCE_HEIGHT = 900;
