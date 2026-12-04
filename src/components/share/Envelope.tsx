import { motion, useReducedMotion } from "framer-motion";
import type { ReactNode } from "react";

/**
 * A hand-drawn Christmas envelope (original doodle). The letter (children) slides out when `open`
 * and tucks back in when closed; the flap with its wax seal folds over it.
 */
export function Envelope({
  open,
  children,
  label,
  width = 300,
  className = "",
}: {
  open: boolean;
  children?: ReactNode;
  label?: string;
  /** Max width in px. Leave room above it (about half its height) for the open flap and letter. */
  width?: number;
  className?: string;
}) {
  const reduce = useReducedMotion();
  const t = (delay: number) => (reduce ? { duration: 0 } : { duration: 0.55, delay, ease: [0.3, 0.7, 0.3, 1] as const });
  const ink = "var(--color-ink)";

  return (
    <div style={{ maxWidth: width }} className={`relative mx-auto aspect-[3/2] w-full select-none ${className}`} role="img" aria-label={label ?? (open ? "An open envelope" : "A sealed envelope")}>
      {/* back of the envelope */}
      <svg viewBox="0 0 240 160" className="absolute inset-0 h-full w-full overflow-visible" aria-hidden>
        <path d="M6 10 Q4 8 8 6 L232 5 Q236 6 235 10 L236 152 Q235 156 231 155 L9 156 Q5 155 6 151 Z" fill="var(--color-paper-light)" stroke={ink} strokeWidth="3" strokeLinejoin="round" />
        <path d="M10 14 L118 92 L230 14" fill="none" stroke={ink} strokeOpacity="0.18" strokeWidth="2" />
      </svg>

      {/* the letter */}
      <motion.div
        className="absolute left-[9%] top-[8%] h-[84%] w-[82%] overflow-hidden rounded-md border-[2.5px] border-ink bg-snow p-2 shadow-[2px_2px_0_var(--color-ink)]"
        initial={false}
        animate={{ y: open ? "-50%" : "0%", zIndex: open ? 3 : 1, opacity: open ? 1 : 0 }}
        transition={open ? { ...t(0.35), opacity: { duration: 0 } } : { ...t(0), opacity: { duration: 0, delay: reduce ? 0 : 0.9 } }}
      >
        {children}
      </motion.div>

      {/* front pocket */}
      <svg viewBox="0 0 240 160" className="absolute inset-0 z-[2] h-full w-full overflow-visible" aria-hidden>
        <path d="M6 40 L120 108 L235 40 L236 152 Q235 156 231 155 L9 156 Q5 155 6 151 Z" fill="var(--color-paper)" stroke={ink} strokeWidth="3" strokeLinejoin="round" />
        <path d="M8 152 L98 94 M232 152 L142 94" stroke={ink} strokeWidth="2.5" strokeLinecap="round" />
        {/* doodles: holly + snowflake + postal lines */}
        <g stroke={ink} strokeWidth="2" strokeLinecap="round" fill="none">
          <path d="M28 136 q8 -10 16 0 q-8 10 -16 0 Z" fill="var(--color-leaf)" />
          <path d="M44 136 q8 -10 16 0 q-8 10 -16 0 Z" fill="var(--color-leaf)" />
          <circle cx="44" cy="128" r="3.5" fill="var(--color-berry)" />
          <path d="M206 124 v16 M198 132 h16 M200.5 126.5 l11 11 M211.5 126.5 l-11 11" strokeWidth="1.8" />
          <path d="M150 140 q8 -4 16 0 t16 0 M150 147 q8 -4 16 0 t16 0" strokeOpacity="0.45" />
        </g>
      </svg>

      {/* flap with the wax seal */}
      <motion.div
        className="absolute inset-x-0 top-0 h-full"
        style={{ transformOrigin: "50% 3%", transformPerspective: 700 }}
        initial={false}
        animate={{ rotateX: open ? 180 : 0, zIndex: open ? 0 : 4 }}
        transition={open ? t(0) : t(0.35)}
      >
        <svg viewBox="0 0 240 160" className="h-full w-full overflow-visible" aria-hidden>
          <path d="M6 9 L120 98 L235 9 Q234 5 230 5 L10 6 Q6 6 6 9 Z" fill="var(--color-paper-light)" stroke={ink} strokeWidth="3" strokeLinejoin="round" />
          <g style={{ opacity: open ? 0 : 1, transition: "opacity .2s" }}>
            <path d="M120 82 m-15 0 a15 14 0 1 0 30 0 a15 15 0 1 0 -30 0" fill="var(--color-berry)" stroke={ink} strokeWidth="2.5" />
            <path d="M120 72 l3 7 7 .5 -5.5 4.5 2 7 -6.5 -4 -6.5 4 2 -7 -5.5 -4.5 7 -.5 Z" fill="var(--color-gold-light)" stroke={ink} strokeWidth="1.2" strokeLinejoin="round" />
          </g>
        </svg>
      </motion.div>
    </div>
  );
}
