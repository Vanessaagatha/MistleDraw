import { useEffect, useRef } from "react";
import { COLORS } from "../../config/palette";
import { withAlpha } from "../../lib/drawing/render";

interface Flake {
  x: number;
  y: number;
  r: number;
  speed: number;
  drift: number;
  phase: number;
  alpha: number;
  frost: boolean;
}

/**
 * Canvas snowfall. Cheap enough to run behind everything: one canvas, no DOM nodes per flake.
 * Pauses when the tab is hidden and renders a still scene for reduced-motion users.
 */
/** `tone="dark"` = ivory flakes on dark backgrounds; `tone="light"` = soft frost-blue flakes on paper. */
export function Snowfall({ density = 1, className = "", tone = "dark" }: { density?: number; className?: string; tone?: "dark" | "light" }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;

    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let flakes: Flake[] = [];
    let width = 0;
    let height = 0;
    let raf = 0;
    let last = performance.now();

    const makeFlake = (anywhere: boolean): Flake => {
      const r = 0.6 + Math.random() ** 2 * 2.4;
      return {
        x: Math.random() * width,
        y: anywhere ? Math.random() * height : -10,
        r,
        speed: 12 + r * 14 + Math.random() * 10,
        drift: 8 + Math.random() * 18,
        phase: Math.random() * Math.PI * 2,
        alpha: 0.25 + Math.random() * 0.6,
        frost: Math.random() < 0.25,
      };
    };

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      width = canvas.clientWidth;
      height = canvas.clientHeight;
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const target = Math.min(240, Math.max(30, Math.round(((width * height) / 12000) * density)));
      while (flakes.length < target) flakes.push(makeFlake(true));
      flakes = flakes.slice(0, target);
    };

    const draw = () => {
      ctx.clearRect(0, 0, width, height);
      for (const f of flakes) {
        ctx.beginPath();
        ctx.fillStyle =
          tone === "light"
            ? f.frost
              ? withAlpha(COLORS.frostDeep, f.alpha * 0.5)
              : withAlpha(COLORS.frost, f.alpha * 0.9)
            : f.frost
              ? withAlpha(COLORS.frost, f.alpha)
              : withAlpha(COLORS.paper, f.alpha);
        ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2);
        ctx.fill();
      }
    };

    const tick = (now: number) => {
      const dt = Math.min((now - last) / 1000, 0.05);
      last = now;
      for (const f of flakes) {
        f.phase += dt * 0.8;
        f.y += f.speed * dt;
        f.x += Math.sin(f.phase) * f.drift * dt;
        if (f.y > height + 10) Object.assign(f, makeFlake(false));
        if (f.x < -10) f.x = width + 10;
        if (f.x > width + 10) f.x = -10;
      }
      draw();
      raf = requestAnimationFrame(tick);
    };

    const ro = new ResizeObserver(() => {
      resize();
      if (reduced) draw();
    });
    ro.observe(canvas);
    resize();

    const onVisibility = () => {
      cancelAnimationFrame(raf);
      if (!document.hidden && !reduced) {
        last = performance.now();
        raf = requestAnimationFrame(tick);
      }
    };
    document.addEventListener("visibilitychange", onVisibility);
    if (reduced) draw();
    else raf = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [density, tone]);

  return <canvas ref={canvasRef} aria-hidden className={`pointer-events-none absolute inset-0 h-full w-full ${className}`} />;
}
