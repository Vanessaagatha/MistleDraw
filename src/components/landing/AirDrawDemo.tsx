import { useEffect, useRef, useState } from "react";

// One continuous "air drawing": a tree, its trunk, two garlands and a star.
// Each "M" is the finger lifting and moving on.
const star = (cx: number, cy: number, r: number) => {
  const pts = Array.from({ length: 10 }, (_, i) => {
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    const rr = i % 2 === 0 ? r : r * 0.45;
    return `${(cx + rr * Math.cos(a)).toFixed(1)} ${(cy + rr * Math.sin(a)).toFixed(1)}`;
  });
  return `M${pts.join(" L")} Z`;
};

const DRAWING = [
  "M200 128 L262 214 L236 214 L292 292 L262 292 L322 372 L78 372 L138 292 L108 292 L164 214 L138 214 Z",
  "M182 372 L182 404 L218 404 L218 372",
  "M150 252 Q205 280 252 240",
  "M126 324 Q206 358 284 306",
  star(200, 98, 24),
].join(" ");

const ORNAMENTS = [
  { x: 176, y: 262, c: "#C8505B" },
  { x: 234, y: 296, c: "#A1D4E4" },
  { x: 200, y: 210, c: "#DDBB79" },
  { x: 152, y: 340, c: "#DDBB79" },
  { x: 256, y: 342, c: "#C8505B" },
  { x: 214, y: 330, c: "#F5EBD8" },
];

const DRAW_MS = 6500;
const HOLD_MS = 2600;
const FADE_MS = 700;

/** Illustration of the experience: a glowing fingertip drawing a Christmas tree in the air, on a loop. */
export function AirDrawDemo() {
  const pathRef = useRef<SVGPathElement>(null);
  const tipRef = useRef<SVGGElement>(null);
  const groupRef = useRef<SVGGElement>(null);
  const [reduced] = useState(() => window.matchMedia("(prefers-reduced-motion: reduce)").matches);
  const [done, setDone] = useState(reduced);

  useEffect(() => {
    const path = pathRef.current;
    const tip = tipRef.current;
    const group = groupRef.current;
    if (!path || !tip || !group) return;
    const len = path.getTotalLength();
    path.style.strokeDasharray = `${len}`;

    if (reduced) {
      path.style.strokeDashoffset = "0";
      tip.style.opacity = "0";
      return;
    }

    let raf = 0;
    let finished = false;
    const start = performance.now();
    const cycle = DRAW_MS + HOLD_MS + FADE_MS;
    const tick = (now: number) => {
      const t = (now - start) % cycle;
      const p = Math.min(t / DRAW_MS, 1);
      path.style.strokeDashoffset = `${len * (1 - p)}`;
      const pt = path.getPointAtLength(len * p);
      tip.setAttribute("transform", `translate(${pt.x} ${pt.y})`);
      tip.style.opacity = p < 1 ? "1" : "0";
      group.style.opacity = t > DRAW_MS + HOLD_MS ? `${1 - (t - DRAW_MS - HOLD_MS) / FADE_MS}` : "1";
      const isDone = p >= 1;
      if (isDone !== finished) {
        finished = isDone;
        setDone(isDone);
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [reduced]);

  return (
    <svg viewBox="40 50 320 380" className="h-full w-full" role="img" aria-label="A glowing fingertip drawing a Christmas tree in the air">
      <defs>
        <linearGradient id="ink" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#F5EBD8" />
          <stop offset="1" stopColor="#DDBB79" />
        </linearGradient>
        <filter id="glow" x="-50%" y="-50%" width="200%" height="200%">
          <feGaussianBlur stdDeviation="4" result="b" />
          <feMerge>
            <feMergeNode in="b" />
            <feMergeNode in="SourceGraphic" />
          </feMerge>
        </filter>
        <radialGradient id="tipGlow">
          <stop offset="0" stopColor="#F5EBD8" stopOpacity="0.95" />
          <stop offset="0.35" stopColor="#DDBB79" stopOpacity="0.55" />
          <stop offset="1" stopColor="#DDBB79" stopOpacity="0" />
        </radialGradient>
      </defs>
      <g ref={groupRef}>
        <path
          ref={pathRef}
          d={DRAWING}
          fill="none"
          stroke="url(#ink)"
          strokeWidth={4}
          strokeLinecap="round"
          strokeLinejoin="round"
          filter="url(#glow)"
        />
        {ORNAMENTS.map((o, i) => (
          <circle
            key={i}
            cx={o.x}
            cy={o.y}
            r={7}
            fill={o.c}
            style={{
              filter: `drop-shadow(0 0 8px ${o.c})`,
              transformOrigin: `${o.x}px ${o.y}px`,
              transform: done ? "scale(1)" : "scale(0)",
              transition: `transform 420ms cubic-bezier(.34,1.56,.64,1) ${i * 90}ms`,
            }}
          />
        ))}
      </g>
      <g ref={tipRef} style={{ transition: "opacity 300ms" }}>
        <circle r={26} fill="url(#tipGlow)" />
        <circle r={5} fill="#F5EBD8" />
      </g>
    </svg>
  );
}
