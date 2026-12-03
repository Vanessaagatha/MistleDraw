import type { NormalizedLandmark } from "@mediapipe/tasks-vision";

export type Gesture = "point" | "open" | "pinch" | "fist" | "unknown";

export type TrackingStatus =
  /** Running, but no hand has been seen yet. */
  | "searching"
  /** A hand is in view. */
  | "tracking"
  /** A hand was being tracked and has left the frame. */
  | "lost";

export interface Point {
  x: number;
  y: number;
}

/** Latest hand data, written by the tracking loop every video frame and read by renderers. */
export interface HandFrame {
  present: boolean;
  /** 21 normalized landmarks in camera space (x, y in 0..1, NOT mirrored). */
  landmarks: NormalizedLandmark[] | null;
  /** "Left" / "Right" as seen by MediaPipe (subject's hand). */
  handedness: string | null;
  gesture: Gesture;
  /** Smoothed index fingertip, normalized camera space (not mirrored). */
  tip: Point | null;
  /** performance.now() of the last frame that contained a hand. */
  lastSeenAt: number;
  /** performance.now() when the hand was declared gone (renderers fade out from here). */
  goneAt: number;
}

export interface TrackingStats {
  fps: number;
  inferenceMs: number;
}

export const LANDMARK = {
  WRIST: 0,
  THUMB_TIP: 4,
  INDEX_MCP: 5,
  INDEX_PIP: 6,
  INDEX_TIP: 8,
  MIDDLE_MCP: 9,
  MIDDLE_PIP: 10,
  MIDDLE_TIP: 12,
  RING_PIP: 14,
  RING_TIP: 16,
  PINKY_PIP: 18,
  PINKY_TIP: 20,
} as const;
