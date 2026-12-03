import { useEffect, useRef, useState } from "react";

const BULB_COLORS = ["#C8505B", "#DDBB79", "#A1D4E4", "#F5EBD8", "#DDBB79"];

/** A string of warm lights draped across the top of the screen, computed for the actual width. */
export function ChristmasLights({ className = "" }: { className?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(([entry]) => setWidth(entry.contentRect.width));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const height = 90;
  const top = 6;
  const sag = 34;
  const swags = Math.max(2, Math.round(width / 340));
  const swagWidth = width / swags;

  const yAt = (x: number) => {
    const t = (x % swagWidth) / swagWidth;
    return top + sag * 4 * t * (1 - t);
  };
  const slopeAt = (x: number) => {
    const t = (x % swagWidth) / swagWidth;
    return (sag * 4 * (1 - 2 * t)) / swagWidth;
  };

  let wire = "";
  for (let i = 0; i < swags; i++) {
    const x0 = i * swagWidth;
    wire += `M ${x0} ${top} Q ${x0 + swagWidth / 2} ${top + sag * 2} ${x0 + swagWidth} ${top} `;
  }

  const perSwag = Math.max(4, Math.round(swagWidth / 52));
  const bulbs: { x: number; y: number; angle: number; color: string; delay: number }[] = [];
  for (let i = 0; i < swags; i++) {
    for (let j = 1; j < perSwag; j++) {
      const x = i * swagWidth + (j / perSwag) * swagWidth;
      const k = bulbs.length;
      bulbs.push({
        x,
        y: yAt(x),
        angle: (Math.atan(slopeAt(x)) * 180) / Math.PI,
        color: BULB_COLORS[k % BULB_COLORS.length],
        delay: (k * 0.37) % 2.6,
      });
    }
  }

  return (
    <div ref={ref} aria-hidden className={`pointer-events-none absolute inset-x-0 top-0 ${className}`} style={{ height }}>
      {width > 0 && (
        <svg width={width} height={height} className="overflow-visible">
          <path d={wire} fill="none" stroke="#1d3b2e" strokeWidth={2} />
          {bulbs.map((b, i) => (
            <g key={i} transform={`translate(${b.x} ${b.y}) rotate(${b.angle})`}>
              <rect x={-3} y={0} width={6} height={6} rx={1.5} fill="#2c4a3b" />
              <g className="animate-twinkle" style={{ animationDelay: `${b.delay}s` }}>
                <ellipse cx={0} cy={15} rx={9} ry={12} fill={b.color} opacity={0.22} />
                <ellipse cx={0} cy={13} rx={4.6} ry={7.5} fill={b.color} style={{ filter: `drop-shadow(0 0 6px ${b.color})` }} />
                <ellipse cx={-1.4} cy={10.5} rx={1.2} ry={2.4} fill="#fff" opacity={0.55} />
              </g>
            </g>
          ))}
        </svg>
      )}
    </div>
  );
}
