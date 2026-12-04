import { useCallback, useEffect, useRef, useState } from "react";
import { canvasToBlob } from "../lib/booth/scene";
import { composeStrip, thumbnail } from "../lib/booth/strip";
import { composeDoodleStrip } from "../lib/booth/doodle";
import { loadStripStyle, saveStripStyle, type StripStyle } from "../config/booth";

/** Builds the strip in a style. */
async function compose(frames: HTMLCanvasElement[], style: StripStyle) {
  // Let the "developing" state paint before the (heavier) doodle work.
  if (style === "doodle") return new Promise<HTMLCanvasElement>((res) => setTimeout(() => res(composeDoodleStrip(frames)), 30));
  return composeStrip(frames);
}

async function print(frames: HTMLCanvasElement[], style: StripStyle, restyled: boolean): Promise<PrintedStrip> {
  const strip = await compose(frames, style);
  const blob = await canvasToBlob(strip, "image/jpeg", 0.9);
  return { blob, url: URL.createObjectURL(blob), width: strip.width, height: strip.height, shots: frames.length, thumb: thumbnail(strip, 180), style, restyled };
}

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
  style: StripStyle;
  /** Re-made in another style from the same shots (no need to print again). */
  restyled: boolean;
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
  const [style, setStyleState] = useState<StripStyle>(loadStripStyle);
  const styleRef = useRef(style);
  const framesRef = useRef<HTMLCanvasElement[]>([]);
  const run = useRef(0);
  const captureRef = useRef(capture);
  useEffect(() => {
    captureRef.current = capture;
  }, [capture]);

  const start = useCallback(async (timerSeconds: number, shotCount: number) => {
    const id = ++run.current;
    const alive = () => run.current === id;
    const frames: HTMLCanvasElement[] = [];
    framesRef.current = frames;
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
    // Nothing is kept automatically: the strip is saved only when the person presses "Save to album".
    const printed = await print(frames, styleRef.current, false);
    if (!alive()) return URL.revokeObjectURL(printed.url);
    setState((s) => ({ ...s, phase: "done", strip: printed }));
  }, []);

  /** Switch Original ⇄ Doodle: remembered, and the strip on screen is re-made from the same shots. */
  const setStyle = useCallback(async (next: StripStyle) => {
    styleRef.current = next;
    setStyleState(next);
    saveStripStyle(next);
    const frames = framesRef.current;
    const id = run.current;
    if (!frames.length) return;
    const printed = await print(frames, next, true);
    if (run.current !== id || styleRef.current !== next) return URL.revokeObjectURL(printed.url);
    setState((s) => {
      if (s.phase !== "done" || !s.strip) {
        URL.revokeObjectURL(printed.url);
        return s;
      }
      URL.revokeObjectURL(s.strip.url);
      return { ...s, strip: printed };
    });
  }, []);

  const cancel = useCallback(() => {
    run.current++;
    framesRef.current = [];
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

  return { ...state, running: state.phase !== "idle" && state.phase !== "done", start, cancel, style, setStyle };
}
