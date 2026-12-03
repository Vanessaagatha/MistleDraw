/** Everything MediaPipe needs. Assets are served from our own origin first (see scripts/prepare-mediapipe.mjs). */
export const VISION_CONFIG = {
  wasmPath: `${import.meta.env.BASE_URL}mediapipe/wasm`,
  modelPath: `${import.meta.env.BASE_URL}models/hand_landmarker.task`,
  /** Used only if the local model file is missing. The model still runs locally in the browser. */
  modelFallbackUrl:
    "https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task",
  numHands: 1,
  minHandDetectionConfidence: 0.6,
  minHandPresenceConfidence: 0.6,
  minTrackingConfidence: 0.5,
  /** How long without a hand before we call tracking "lost" (ms)… */
  lostAfterMs: 450,
  /** …and how many detection frames in a row must miss it. A single missed frame is ignored. */
  lostAfterFrames: 3,
  /**
   * Portion of the camera frame (each edge) that maps outside the canvas.
   * Lets people reach the canvas edges without stretching to the camera's edge.
   */
  reachMargin: { x: 0.12, y: 0.1 },
} as const;

export type SmoothingLevel = "low" | "medium" | "high";

/** One Euro filter presets: lower minCutoff = steadier, higher beta = more responsive on fast moves. */
export const SMOOTHING_PRESETS: Record<SmoothingLevel, { minCutoff: number; beta: number }> = {
  low: { minCutoff: 3.0, beta: 0.02 },
  medium: { minCutoff: 1.2, beta: 0.012 },
  high: { minCutoff: 0.5, beta: 0.006 },
};
