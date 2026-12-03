import { COLORS } from "../../config/palette";
import { HandLandmarker } from "@mediapipe/tasks-vision";
import { useEffect, useRef, type RefObject } from "react";
import type { CollabRoom } from "../../lib/collab/room";
import { coverTransform, toStage, cameraToSelfie } from "../../lib/drawing/geometry";
import { drawStroke, withAlpha } from "../../lib/drawing/render";
import type { StrokeStore } from "../../lib/drawing/strokeStore";
import type { HandFrame } from "../../lib/vision/types";

interface Spark {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  max: number;
  size: number;
  color: string;
}

const FADE_MS = 650;
const PRESENCE_STALE_MS = 1500;
const CONNECTIONS = HandLandmarker.HAND_CONNECTIONS;

/**
 * The main stage: your camera fills the screen and the ink sits on top of it.
 * Two canvases: "ink" (finished strokes, redrawn only when they change) and
 * "live" (strokes in progress, cursors, sparkles), redrawn every frame.
 */
export function Stage({
  videoRef,
  frameRef,
  store,
  roomRef,
  cameraActive,
  mirror,
  color,
  size,
  showSkeleton,
}: {
  videoRef: RefObject<HTMLVideoElement | null>;
  frameRef: RefObject<HandFrame>;
  store: StrokeStore;
  roomRef: RefObject<CollabRoom | null>;
  cameraActive: boolean;
  mirror: boolean;
  color: string;
  size: number;
  showSkeleton: boolean;
}) {
  const inkRef = useRef<HTMLCanvasElement>(null);
  const liveRef = useRef<HTMLCanvasElement>(null);
  const opts = useRef({ mirror, color, size, showSkeleton });
  useEffect(() => {
    opts.current = { mirror, color, size, showSkeleton };
  }, [mirror, color, size, showSkeleton]);

  useEffect(() => {
    const ink = inkRef.current;
    const live = liveRef.current;
    const ictx = ink?.getContext("2d");
    const lctx = live?.getContext("2d");
    if (!ink || !live || !ictx || !lctx) return;

    let w = 0;
    let h = 0;
    let dpr = 1;
    let raf = 0;
    let inkKey = "";
    let sparks: Spark[] = [];
    let lastTip: { x: number; y: number } | null = null;
    let prev = performance.now();
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    const resize = () => {
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      w = live.clientWidth;
      h = live.clientHeight;
      for (const c of [ink, live]) {
        c.width = Math.round(w * dpr);
        c.height = Math.round(h * dpr);
      }
      ictx.setTransform(dpr, 0, 0, dpr, 0, 0);
      lctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      inkKey = "";
    };
    const ro = new ResizeObserver(resize);
    ro.observe(live);
    resize();

    const spark = (x: number, y: number, c: string) => {
      sparks.push({
        x: x + (Math.random() - 0.5) * 8,
        y: y + (Math.random() - 0.5) * 8,
        vx: (Math.random() - 0.5) * 40,
        vy: (Math.random() - 0.5) * 40 + 14,
        life: 0,
        max: 0.45 + Math.random() * 0.55,
        size: 0.8 + Math.random() * 1.8,
        color: Math.random() < 0.55 ? c : Math.random() < 0.5 ? COLORS.paper : COLORS.gold,
      });
    };

    const glow = (x: number, y: number, r: number, c: string, a: number) => {
      const g = lctx.createRadialGradient(x, y, 0, x, y, r);
      g.addColorStop(0, withAlpha(c, 0.55 * a));
      g.addColorStop(0.4, withAlpha(c, 0.2 * a));
      g.addColorStop(1, withAlpha(c, 0));
      lctx.fillStyle = g;
      lctx.beginPath();
      lctx.arc(x, y, r, 0, Math.PI * 2);
      lctx.fill();
    };

    const draw = (now: number) => {
      raf = requestAnimationFrame(draw);
      const dt = Math.min((now - prev) / 1000, 0.05);
      prev = now;
      const { mirror: m, color: c, size: s, showSkeleton: skel } = opts.current;
      const video = videoRef.current;
      const t = coverTransform(video?.videoWidth || 1280, video?.videoHeight || 720, w, h);
      const px = (s * h) / 900;

      // ---- ink layer: only when the finished strokes or the geometry changed
      const key = `${store.committedVersion}|${w}x${h}|${m}|${t.vw}x${t.vh}`;
      if (key !== inkKey) {
        inkKey = key;
        ictx.clearRect(0, 0, w, h);
        for (const st of store.finished()) drawStroke(ictx, st, t, m, h);
        live.dataset.strokes = String(store.finished().length);
      }

      // ---- live layer
      lctx.clearRect(0, 0, w, h);
      for (const st of store.active()) drawStroke(lctx, st, t, m, h);

      // Collaborators' cursors with name tags
      const room = roomRef.current;
      if (room?.active) {
        lctx.font = "600 12px Manrope, system-ui, sans-serif";
        lctx.textBaseline = "middle";
        for (const [id, p] of room.presences) {
          if (now - p.at > PRESENCE_STALE_MS) continue;
          const pos = toStage(t, p.u, p.v, m);
          const pc = room.colorOf(id);
          glow(pos.x, pos.y, p.drawing ? 26 : 18, pc, 1);
          lctx.fillStyle = pc;
          lctx.beginPath();
          lctx.arc(pos.x, pos.y, p.drawing ? 6 : 4, 0, Math.PI * 2);
          lctx.fill();
          const name = room.nameOf(id);
          const tw = lctx.measureText(name).width;
          lctx.fillStyle = withAlpha(COLORS.forestDeep, 0.78);
          lctx.beginPath();
          lctx.roundRect(pos.x + 12, pos.y - 22, tw + 16, 22, 11);
          lctx.fill();
          lctx.fillStyle = pc;
          lctx.fillText(name, pos.x + 20, pos.y - 11);
        }
      }

      // Hand skeleton (optional)
      const frame = frameRef.current;
      if (skel && frame.landmarks) {
        const lm = frame.landmarks;
        const at = (i: number) => toStage(t, cameraToSelfie(lm[i].x), lm[i].y, m);
        lctx.strokeStyle = withAlpha(COLORS.frost, 0.7);
        lctx.lineWidth = 1.5;
        for (const { start, end } of CONNECTIONS) {
          const a = at(start);
          const b = at(end);
          lctx.beginPath();
          lctx.moveTo(a.x, a.y);
          lctx.lineTo(b.x, b.y);
          lctx.stroke();
        }
        lctx.fillStyle = withAlpha(COLORS.paper, 0.9);
        for (let i = 0; i < lm.length; i++) {
          const p = at(i);
          lctx.beginPath();
          lctx.arc(p.x, p.y, 2.5, 0, Math.PI * 2);
          lctx.fill();
        }
      }

      // My cursor
      const alpha = frame.present ? 1 : frame.tip && frame.goneAt ? Math.max(0, 1 - (now - frame.goneAt) / FADE_MS) : 0;
      if (frame.tip && alpha > 0) {
        const p = toStage(t, cameraToSelfie(frame.tip.x), frame.tip.y, m);
        const drawing = frame.present && frame.gesture === "point";
        live.dataset.cursor = `${Math.round(p.x)},${Math.round(p.y)}`;
        live.dataset.gesture = frame.gesture;
        if (lastTip && frame.present && !reduced) {
          const n = Math.min(drawing ? 5 : 2, Math.floor(Math.hypot(p.x - lastTip.x, p.y - lastTip.y) / 7));
          for (let i = 0; i < n; i++) spark(lastTip.x + ((p.x - lastTip.x) * i) / Math.max(n, 1), lastTip.y + ((p.y - lastTip.y) * i) / Math.max(n, 1), c);
        }
        lastTip = frame.present ? p : null;

        const r = Math.max(5, px / 2);
        glow(p.x, p.y, r * (drawing ? 4.2 : 3), c, alpha * (drawing ? 1 : 0.6));
        if (drawing) {
          lctx.fillStyle = withAlpha(c, 0.95 * alpha);
          lctx.beginPath();
          lctx.arc(p.x, p.y, r, 0, Math.PI * 2);
          lctx.fill();
          lctx.fillStyle = withAlpha(COLORS.snow, alpha);
          lctx.beginPath();
          lctx.arc(p.x, p.y, Math.max(2, r * 0.38), 0, Math.PI * 2);
          lctx.fill();
        } else {
          // Brush lifted: a hollow ring
          lctx.strokeStyle = withAlpha(c, 0.9 * alpha);
          lctx.lineWidth = 2;
          lctx.beginPath();
          lctx.arc(p.x, p.y, r + 3, 0, Math.PI * 2);
          lctx.stroke();
        }
      } else {
        lastTip = null;
        delete live.dataset.cursor;
        delete live.dataset.gesture;
      }

      sparks = sparks.filter((sp) => (sp.life += dt) < sp.max).slice(-160);
      for (const sp of sparks) {
        sp.x += sp.vx * dt;
        sp.y += sp.vy * dt;
        const a = 1 - sp.life / sp.max;
        lctx.fillStyle = withAlpha(sp.color, a);
        lctx.beginPath();
        lctx.arc(sp.x, sp.y, sp.size * a + 0.3, 0, Math.PI * 2);
        lctx.fill();
      }
    };
    raf = requestAnimationFrame(draw);
    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
    };
  }, [frameRef, roomRef, store, videoRef]);

  return (
    <div className="absolute inset-0 overflow-hidden bg-forest">
      <video
        ref={videoRef}
        data-testid="camera-video"
        playsInline
        muted
        className={`absolute inset-0 h-full w-full object-cover transition-opacity duration-700 ${mirror ? "-scale-x-100" : ""} ${
          cameraActive ? "opacity-100" : "opacity-0"
        }`}
      />
      {/* Colour grade: a soft evergreen vignette so the ink glows like lights at dusk */}
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            `radial-gradient(ellipse at center, ${withAlpha(COLORS.forestDeep, 0)} 45%, ${withAlpha(COLORS.forestDeep, 0.6)} 100%), linear-gradient(to bottom, ${withAlpha(COLORS.forestDeep, 0.35)}, ${withAlpha(COLORS.forestDeep, 0)} 22%, ${withAlpha(COLORS.forestDeep, 0)} 70%, ${withAlpha(COLORS.forestDeep, 0.55)})`,
        }}
      />
      <canvas ref={inkRef} aria-hidden className="absolute inset-0 h-full w-full" />
      <canvas ref={liveRef} data-testid="drawing-canvas" aria-label="Drawing canvas" className="absolute inset-0 h-full w-full" />
    </div>
  );
}
