import { useEffect, useLayoutEffect, useRef, type RefObject } from "react";
import { VISION_CONFIG } from "../../config/vision";
import { toCanvasPoint } from "../../lib/vision/mapping";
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
const SPARK_COLORS = ["#F5EBD8", "#DDBB79"];

/**
 * The studio canvas. Phase 1 renders the live fingertip cursor; Phase 2 will add ink.
 * It reads the latest hand frame from a ref in its own animation loop, so tracking
 * and rendering stay decoupled.
 */
export function DrawingCanvas({
  frameRef,
  mirror,
  color,
  size,
}: {
  frameRef: RefObject<HandFrame>;
  mirror: boolean;
  color: string;
  size: number;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const opts = useRef({ mirror, color, size });
  useLayoutEffect(() => {
    opts.current = { mirror, color, size };
  }, [mirror, color, size]);

  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;

    let width = 0;
    let height = 0;
    let raf = 0;
    let sparks: Spark[] = [];
    let last: { x: number; y: number } | null = null;
    let prevTime = performance.now();
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      width = canvas.clientWidth;
      height = canvas.clientHeight;
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    const ro = new ResizeObserver(resize);
    ro.observe(canvas);
    resize();

    const glow = (x: number, y: number, radius: number, c: string, alpha: number) => {
      const g = ctx.createRadialGradient(x, y, 0, x, y, radius);
      g.addColorStop(0, withAlpha(c, 0.55 * alpha));
      g.addColorStop(0.4, withAlpha(c, 0.22 * alpha));
      g.addColorStop(1, withAlpha(c, 0));
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(x, y, radius, 0, Math.PI * 2);
      ctx.fill();
    };

    const draw = (now: number) => {
      raf = requestAnimationFrame(draw);
      const dt = Math.min((now - prevTime) / 1000, 0.05);
      prevTime = now;
      const { mirror: m, color: c, size: s } = opts.current;
      const frame: HandFrame = frameRef.current;
      ctx.clearRect(0, 0, width, height);

      const alpha = frame.present ? 1 : frame.tip && frame.goneAt ? Math.max(0, 1 - (now - frame.goneAt) / FADE_MS) : 0;

      if (frame.tip && alpha > 0) {
        const p = toCanvasPoint(frame.tip, width, height, m, VISION_CONFIG.reachMargin);
        canvas.dataset.cursor = `${Math.round(p.x)},${Math.round(p.y)}`;
        canvas.dataset.gesture = frame.gesture;

        // Sparkle trail while moving.
        if (last && !reduced && frame.present) {
          const dist = Math.hypot(p.x - last.x, p.y - last.y);
          const count = Math.min(4, Math.floor(dist / 6));
          for (let i = 0; i < count; i++) {
            const t = i / Math.max(count, 1);
            sparks.push({
              x: last.x + (p.x - last.x) * t + (Math.random() - 0.5) * 6,
              y: last.y + (p.y - last.y) * t + (Math.random() - 0.5) * 6,
              vx: (Math.random() - 0.5) * 30,
              vy: (Math.random() - 0.5) * 30 + 12,
              life: 0,
              max: 0.5 + Math.random() * 0.5,
              size: 0.8 + Math.random() * 1.8,
              color: Math.random() < 0.5 ? c : SPARK_COLORS[Math.floor(Math.random() * SPARK_COLORS.length)],
            });
          }
        }
        last = frame.present ? { x: p.x, y: p.y } : null;

        const lifted = frame.gesture === "open" || frame.gesture === "fist";
        const r = s / 2;
        glow(p.x, p.y, r * (lifted ? 3 : 4.2), c, alpha * (lifted ? 0.6 : 1));
        if (lifted) {
          // Brush lifted: a hollow ring.
          ctx.strokeStyle = withAlpha(c, 0.85 * alpha);
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
          ctx.stroke();
        } else {
          ctx.fillStyle = withAlpha(c, 0.9 * alpha);
          ctx.beginPath();
          ctx.arc(p.x, p.y, r * (frame.gesture === "pinch" ? 0.6 : 1), 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = withAlpha("#FFFBF2", alpha);
          ctx.beginPath();
          ctx.arc(p.x, p.y, Math.max(2, r * 0.35), 0, Math.PI * 2);
          ctx.fill();
        }
      } else {
        last = null;
        delete canvas.dataset.cursor;
        delete canvas.dataset.gesture;
      }

      // Update and draw sparks.
      sparks = sparks.filter((sp) => (sp.life += dt) < sp.max).slice(-120);
      for (const sp of sparks) {
        sp.x += sp.vx * dt;
        sp.y += sp.vy * dt;
        const a = 1 - sp.life / sp.max;
        ctx.fillStyle = withAlpha(sp.color, a);
        ctx.beginPath();
        ctx.arc(sp.x, sp.y, sp.size * a + 0.3, 0, Math.PI * 2);
        ctx.fill();
      }
    };
    raf = requestAnimationFrame(draw);

    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
    };
  }, [frameRef]);

  return <canvas ref={canvasRef} data-testid="drawing-canvas" aria-label="Drawing canvas" className="absolute inset-0 h-full w-full" />;
}

/** #RRGGBB + alpha → rgba() */
function withAlpha(hex: string, a: number) {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${Math.max(0, Math.min(1, a))})`;
}
