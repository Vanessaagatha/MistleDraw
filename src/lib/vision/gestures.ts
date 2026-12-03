import type { NormalizedLandmark } from "@mediapipe/tasks-vision";
import { LANDMARK, type Gesture } from "./types";

function dist(a: NormalizedLandmark, b: NormalizedLandmark) {
  return Math.hypot(a.x - b.x, a.y - b.y, (a.z - b.z) * 0.5);
}

/** A finger is extended when its tip is clearly farther from the wrist than its middle joint. */
function isExtended(lm: NormalizedLandmark[], pip: number, tip: number) {
  const wrist = lm[LANDMARK.WRIST];
  return dist(wrist, lm[tip]) > dist(wrist, lm[pip]) * 1.15;
}

/**
 * Classifies a single hand pose from its 21 landmarks.
 * Rotation- and scale-tolerant: everything is relative to the hand's own size.
 */
export function classifyGesture(lm: NormalizedLandmark[]): Gesture {
  if (lm.length < 21) return "unknown";
  const handSize = dist(lm[LANDMARK.WRIST], lm[LANDMARK.MIDDLE_MCP]);
  if (handSize < 1e-4) return "unknown";

  const index = isExtended(lm, LANDMARK.INDEX_PIP, LANDMARK.INDEX_TIP);
  const middle = isExtended(lm, LANDMARK.MIDDLE_PIP, LANDMARK.MIDDLE_TIP);
  const ring = isExtended(lm, LANDMARK.RING_PIP, LANDMARK.RING_TIP);
  const pinky = isExtended(lm, LANDMARK.PINKY_PIP, LANDMARK.PINKY_TIP);
  const pinchGap = dist(lm[LANDMARK.THUMB_TIP], lm[LANDMARK.INDEX_TIP]) / handSize;

  if (pinchGap < 0.3 && !ring && !pinky) return "pinch";
  if (index && !middle && !ring && !pinky) return "point";
  if (index && middle && ring && pinky) return "open";
  if (!index && !middle && !ring && !pinky) return "fist";
  return "unknown";
}

/** Requires a gesture to be seen for a few frames in a row before reporting it (avoids flicker). */
export class GestureStabilizer {
  private candidate: Gesture = "unknown";
  private count = 0;
  private stable: Gesture = "unknown";
  private readonly framesNeeded: number;

  constructor(framesNeeded = 3) {
    this.framesNeeded = framesNeeded;
  }

  push(g: Gesture): Gesture {
    if (g === this.candidate) {
      this.count++;
    } else {
      this.candidate = g;
      this.count = 1;
    }
    if (this.count >= this.framesNeeded) this.stable = this.candidate;
    return this.stable;
  }

  reset() {
    this.candidate = this.stable = "unknown";
    this.count = 0;
  }
}
