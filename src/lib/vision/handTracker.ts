import { FilesetResolver, HandLandmarker, type HandLandmarkerResult } from "@mediapipe/tasks-vision";
import { VISION_CONFIG } from "../../config/vision";

export type Delegate = "GPU" | "CPU";

export interface LoadedTracker {
  landmarker: HandLandmarker;
  delegate: Delegate;
}

export class ModelLoadError extends Error {
  readonly kind: "network" | "runtime";
  constructor(message: string, kind: "network" | "runtime") {
    super(message);
    this.kind = kind;
  }
}

/** Downloads the model with progress. Rejects HTML responses (an SPA fallback page is not a model). */
async function fetchModel(url: string, onProgress: (p: number) => void): Promise<Uint8Array> {
  const res = await fetch(url);
  const type = res.headers.get("content-type") ?? "";
  if (!res.ok || type.includes("text/html")) throw new Error(`Model not found at ${url} (HTTP ${res.status})`);
  const total = Number(res.headers.get("content-length")) || 0;
  if (!res.body || !total) {
    const buf = new Uint8Array(await res.arrayBuffer());
    onProgress(1);
    return buf;
  }
  const reader = res.body.getReader();
  const chunks: Uint8Array[] = [];
  let received = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    chunks.push(value);
    received += value.length;
    onProgress(Math.min(received / total, 1));
  }
  const out = new Uint8Array(received);
  let offset = 0;
  for (const c of chunks) {
    out.set(c, offset);
    offset += c.length;
  }
  return out;
}

async function loadModelBytes(onProgress: (p: number) => void) {
  try {
    return await fetchModel(VISION_CONFIG.modelPath, onProgress);
  } catch {
    try {
      return await fetchModel(VISION_CONFIG.modelFallbackUrl, onProgress);
    } catch (err) {
      throw new ModelLoadError(`Couldn't download the hand-tracking model. ${(err as Error).message}`, "network");
    }
  }
}

async function create(onProgress: (p: number) => void): Promise<LoadedTracker> {
  let fileset;
  try {
    fileset = await FilesetResolver.forVisionTasks(VISION_CONFIG.wasmPath);
  } catch (err) {
    throw new ModelLoadError(`Couldn't load the vision runtime. ${(err as Error).message}`, "network");
  }
  const modelAssetBuffer = await loadModelBytes(onProgress);

  const options = (delegate: Delegate) => ({
    baseOptions: { modelAssetBuffer, delegate },
    runningMode: "VIDEO" as const,
    numHands: VISION_CONFIG.numHands,
    minHandDetectionConfidence: VISION_CONFIG.minHandDetectionConfidence,
    minHandPresenceConfidence: VISION_CONFIG.minHandPresenceConfidence,
    minTrackingConfidence: VISION_CONFIG.minTrackingConfidence,
  });

  // GPU (WebGL) is much faster; fall back to CPU where it isn't available.
  try {
    return { landmarker: await HandLandmarker.createFromOptions(fileset, options("GPU")), delegate: "GPU" };
  } catch {
    try {
      return { landmarker: await HandLandmarker.createFromOptions(fileset, options("CPU")), delegate: "CPU" };
    } catch (err) {
      throw new ModelLoadError(`Hand tracking couldn't start on this device. ${(err as Error).message}`, "runtime");
    }
  }
}

let pending: Promise<LoadedTracker> | null = null;
let lastTimestamp = 0;

/**
 * Loads the Hand Landmarker once per page and reuses it across studio visits.
 * A failed load is not cached, so "Try again" really retries.
 */
export function loadHandTracker(onProgress: (p: number) => void = () => {}): Promise<LoadedTracker> {
  if (!pending) {
    pending = create(onProgress).catch((err) => {
      pending = null;
      throw err;
    });
  }
  return pending;
}

/** MediaPipe requires strictly increasing timestamps for VIDEO mode, across the tracker's whole life. */
export function detectHands(landmarker: HandLandmarker, video: HTMLVideoElement, now: number): HandLandmarkerResult {
  lastTimestamp = Math.max(now, lastTimestamp + 1);
  return landmarker.detectForVideo(video, lastTimestamp);
}

export { HandLandmarker };
