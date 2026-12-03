import { useCallback, useEffect, useRef, useState, type RefObject } from "react";
import { SMOOTHING_PRESETS, VISION_CONFIG, type SmoothingLevel } from "../config/vision";
import { classifyGesture, GestureStabilizer } from "../lib/vision/gestures";
import { detectHands, loadHandTracker, ModelLoadError, type Delegate, type LoadedTracker } from "../lib/vision/handTracker";
import { PointSmoother } from "../lib/vision/oneEuroFilter";
import { LANDMARK, type Gesture, type HandFrame, type TrackingStats, type TrackingStatus } from "../lib/vision/types";

export type ModelStatus = "loading" | "ready" | "error";

const emptyFrame = (): HandFrame => ({
  present: false,
  landmarks: null,
  handedness: null,
  gesture: "unknown",
  tip: null,
  lastSeenAt: 0,
  goneAt: 0,
});

/**
 * Runs MediaPipe Hand Landmarker on every new video frame.
 *
 * Per-frame data lives in refs (`frameRef`, `statsRef`) so renderers can read it
 * in their own animation loop without re-rendering React 30 times a second.
 * React state only changes when something meaningful changes (status, gesture).
 */
export function useHandTracking(
  videoRef: RefObject<HTMLVideoElement | null>,
  { running, smoothing }: { running: boolean; smoothing: SmoothingLevel },
) {
  const [modelStatus, setModelStatus] = useState<ModelStatus>("loading");
  const [modelProgress, setModelProgress] = useState(0);
  const [modelError, setModelError] = useState<string | null>(null);
  const [delegate, setDelegate] = useState<Delegate | null>(null);
  const [status, setStatus] = useState<TrackingStatus>("searching");
  const [gesture, setGesture] = useState<Gesture>("unknown");
  const [attempt, setAttempt] = useState(0);

  const trackerRef = useRef<LoadedTracker | null>(null);
  const frameRef = useRef<HandFrame>(emptyFrame());
  const statsRef = useRef<TrackingStats>({ fps: 0, inferenceMs: 0 });
  const smootherRef = useRef(new PointSmoother(SMOOTHING_PRESETS.medium.minCutoff, SMOOTHING_PRESETS.medium.beta));

  useEffect(() => {
    const p = SMOOTHING_PRESETS[smoothing];
    smootherRef.current.configure(p.minCutoff, p.beta);
  }, [smoothing]);

  // Load the model (once per page; retried on demand).
  useEffect(() => {
    let cancelled = false;
    loadHandTracker((p) => !cancelled && setModelProgress(p))
      .then((tracker) => {
        if (cancelled) return;
        trackerRef.current = tracker;
        setDelegate(tracker.delegate);
        setModelProgress(1);
        setModelStatus("ready");
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        setModelError(err instanceof ModelLoadError ? err.message : `Hand tracking failed to load. ${String(err)}`);
        setModelStatus("error");
      });
    return () => {
      cancelled = true;
    };
  }, [attempt]);

  const retryModel = useCallback(() => {
    setModelStatus("loading");
    setModelError(null);
    setModelProgress(0);
    setAttempt((a) => a + 1);
  }, []);

  // The detection loop.
  useEffect(() => {
    const tracker = trackerRef.current;
    if (!running || modelStatus !== "ready" || !tracker) {
      frameRef.current = emptyFrame();
      setStatus("searching");
      setGesture("unknown");
      return;
    }

    const stabilizer = new GestureStabilizer(3);
    smootherRef.current.reset();
    let raf = 0;
    let lastVideoTime = -1;
    let currentStatus: TrackingStatus = "searching";
    let currentGesture: Gesture = "unknown";
    let misses = 0;
    let fpsFrames = 0;
    let fpsSince = performance.now();

    const publishStatus = (s: TrackingStatus) => {
      if (s !== currentStatus) {
        currentStatus = s;
        setStatus(s);
      }
    };
    const publishGesture = (g: Gesture) => {
      if (g !== currentGesture) {
        currentGesture = g;
        setGesture(g);
      }
    };

    const step = () => {
      raf = requestAnimationFrame(step);
      const video = videoRef.current;
      if (!video || video.readyState < 2 || video.videoWidth === 0 || video.currentTime === lastVideoTime) return;
      lastVideoTime = video.currentTime;

      const now = performance.now();
      let result;
      try {
        result = detectHands(tracker.landmarker, video, now);
      } catch {
        return; // a single bad frame (e.g. during a device switch) is not fatal
      }
      const inference = performance.now() - now;
      statsRef.current.inferenceMs = statsRef.current.inferenceMs * 0.9 + inference * 0.1;
      fpsFrames++;
      if (now - fpsSince >= 1000) {
        statsRef.current.fps = Math.round((fpsFrames * 1000) / (now - fpsSince));
        fpsFrames = 0;
        fpsSince = now;
      }

      const frame = frameRef.current;
      const landmarks = result.landmarks[0];
      if (landmarks && landmarks.length === 21) {
        if (!frame.present) smootherRef.current.reset(); // re-entering: don't sweep from the old position
        misses = 0;
        const raw = landmarks[LANDMARK.INDEX_TIP];
        const g = stabilizer.push(classifyGesture(landmarks));
        frameRef.current = {
          present: true,
          landmarks,
          handedness: result.handedness[0]?.[0]?.categoryName ?? null,
          gesture: g,
          tip: smootherRef.current.filter(raw.x, raw.y, now),
          lastSeenAt: now,
          goneAt: 0,
        };
        publishStatus("tracking");
        publishGesture(g);
      } else {
        // Hold the last pose through brief misses; only then declare the hand gone.
        misses++;
        const gone = misses >= VISION_CONFIG.lostAfterFrames && now - frame.lastSeenAt > VISION_CONFIG.lostAfterMs;
        if (gone && frame.present) {
          frameRef.current = { ...frame, present: false, landmarks: null, goneAt: now };
        }
        if (gone && currentStatus === "tracking") {
          stabilizer.reset();
          publishStatus("lost");
          publishGesture("unknown");
        }
      }
    };
    raf = requestAnimationFrame(step);

    return () => {
      cancelAnimationFrame(raf);
      frameRef.current = emptyFrame();
    };
  }, [running, modelStatus, videoRef]);

  return { modelStatus, modelProgress, modelError, retryModel, delegate, status, gesture, frameRef, statsRef };
}
