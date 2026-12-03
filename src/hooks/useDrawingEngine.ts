import { useEffect, useRef, type RefObject } from "react";
import type { CollabRoom } from "../lib/collab/room";
import { cameraToSelfie } from "../lib/drawing/geometry";
import { PenEngine } from "../lib/drawing/penEngine";
import type { StrokeStore } from "../lib/drawing/strokeStore";
import type { DrawOp } from "../lib/drawing/types";
import type { HandFrame } from "../lib/vision/types";

const PRESENCE_MS = 66; // ~15 cursor updates per second to collaborators

/**
 * Connects hand tracking to the canvas: every animation frame, the pen engine turns the
 * latest hand frame into drawing operations, which are applied locally and sent to the room.
 */
export function useDrawingEngine({
  frameRef,
  store,
  roomRef,
  author,
  color,
  size,
  enabled,
}: {
  frameRef: RefObject<HandFrame>;
  store: StrokeStore;
  roomRef: RefObject<CollabRoom | null>;
  author: string;
  color: string;
  size: number;
  enabled: boolean;
}) {
  const engineRef = useRef<PenEngine | null>(null);
  const opts = useRef({ color, size, enabled });
  useEffect(() => {
    opts.current = { color, size, enabled };
  }, [color, size, enabled]);

  useEffect(() => {
    const commit = (op: DrawOp) => {
      store.apply(op);
      roomRef.current?.sendOp(op);
    };
    const engine = new PenEngine(author, commit);
    engineRef.current = engine;

    let raf = 0;
    let lastPresence = 0;
    let presenceShown = false;
    const tick = (now: number) => {
      raf = requestAnimationFrame(tick);
      const frame = frameRef.current;
      engine.color = opts.current.color;
      engine.size = opts.current.size;
      engine.enabled = opts.current.enabled;
      engine.update(frame, now);

      const room = roomRef.current;
      if (room?.active && now - lastPresence >= PRESENCE_MS) {
        lastPresence = now;
        if (frame.present && frame.tip) {
          room.sendPresence({ u: cameraToSelfie(frame.tip.x), v: frame.tip.y, drawing: engine.drawing });
          presenceShown = true;
        } else if (presenceShown) {
          room.sendPresence(null);
          presenceShown = false;
        }
      }
    };
    raf = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(raf);
      engine.lift();
      engineRef.current = null;
    };
  }, [author, frameRef, roomRef, store]);

  return engineRef;
}
