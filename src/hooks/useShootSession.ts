import { useCallback, useEffect, useRef, useState } from "react";
import { canvasToBlob } from "../lib/booth/scene";
import { composeStrip, thumbnail } from "../lib/booth/strip";

export type ShootPhase = "idle" | "countdown" | "pose" | "flash" | "between" | "developing" | "done";

export interface PrintedStrip {
  blob: Blob;
  url: string;
  width: number;
  height: number;
  /** Frames in the strip. */
  shots: number;
  /** Small JPEG data URL, used when the strip is saved to an album. */
  thumb: string;
}

export interface ShootState {
  phase: ShootPhase;
  shot: number;
  count: number;
  shots: string[];
  strip: PrintedStrip | null;
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const IDLE: ShootState = { phase: "idle", shot: 0, count: 0, shots: [], strip: null };

/**
 * The photobooth sequence: N shots, each with a countdown, a flash and a short pause,
 * then the frames are developed into one strip. `capture` renders the current frame.
 */
export function useShootSession(capture: () => HTMLCanvasElement) {
  const [state, setState] = useState<ShootState>(IDLE);
  const run = useRef(0);
  const captureRef = useRef(capture);
  useEffect(() => {
    captureRef.current = capture;
  }, [capture]);

  const start = useCallback(async (timerSeconds: number, shotCount: number) => {
    const id = ++run.current;
    const alive = () => run.current === id;
    const frames: HTMLCanvasElement[] = [];
    setState((s) => {
      if (s.strip) URL.revokeObjectURL(s.strip.url);
      return { ...IDLE, phase: "countdown" };
    });

    for (let i = 0; i < shotCount; i++) {
      for (let c = timerSeconds; c > 0; c--) {
        setState((s) => ({ ...s, phase: "countdown", shot: i, count: c }));
        await sleep(1000);
        if (!alive()) return;
      }
      setState((s) => ({ ...s, phase: "pose", shot: i, count: 0 }));
      await sleep(timerSeconds ? 250 : 700);
      if (!alive()) return;

      const frame = captureRef.current();
      frames.push(frame);
      const preview = thumbnail(frame, 240);
      setState((s) => ({ ...s, phase: "flash", shots: [...s.shots, preview] }));
      await sleep(380);
      if (!alive()) return;
      if (i < shotCount - 1) {
        setState((s) => ({ ...s, phase: "between" }));
        await sleep(1100);
        if (!alive()) return;
      }
    }

    setState((s) => ({ ...s, phase: "developing" }));
    const strip = composeStrip(frames);
    const blob = await canvasToBlob(strip, "image/jpeg", 0.9);
    if (!alive()) return;
    // Nothing is kept automatically: the strip is saved only when the person presses "Save to album".
    const printed = { blob, url: URL.createObjectURL(blob), width: strip.width, height: strip.height, shots: frames.length, thumb: thumbnail(strip, 180) };
    setState((s) => ({ ...s, phase: "done", strip: printed }));
  }, []);

  const cancel = useCallback(() => {
    run.current++;
    setState((s) => {
      if (s.strip) URL.revokeObjectURL(s.strip.url);
      return IDLE;
    });
  }, []);

  // Leaving the booth stops a shoot in progress.
  useEffect(
    () => () => {
      run.current++;
    },
    [],
  );

  return { ...state, running: state.phase !== "idle" && state.phase !== "done", start, cancel };
}
