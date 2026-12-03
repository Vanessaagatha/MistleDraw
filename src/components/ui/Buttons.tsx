import { motion } from "framer-motion";
import type { ComponentProps, ReactNode } from "react";

/** Primary call to action: warm gold, with a soft glow that grows on hover. */
export function GoldButton({ children, className = "", ...props }: ComponentProps<typeof motion.button>) {
  return (
    <motion.button
      whileHover={{ scale: 1.03 }}
      whileTap={{ scale: 0.97 }}
      transition={{ type: "spring", stiffness: 400, damping: 22 }}
      className={`focus-ring group relative inline-flex items-center justify-center gap-2.5 rounded-full bg-gold px-8 py-4 text-base font-semibold text-forest shadow-[0_0_0_1px_rgba(245,235,216,0.35)_inset,0_12px_40px_-8px_rgba(221,187,121,0.65)] transition-shadow duration-300 hover:shadow-[0_0_0_1px_rgba(245,235,216,0.5)_inset,0_16px_60px_-6px_rgba(221,187,121,0.9)] disabled:opacity-50 ${className}`}
      {...props}
    >
      {children}
    </motion.button>
  );
}

export function GhostButton({ children, className = "", ...props }: ComponentProps<"button">) {
  return (
    <button
      className={`focus-ring inline-flex items-center justify-center gap-2 rounded-full border border-ivory/20 px-5 py-2.5 text-sm font-medium text-ivory/90 transition hover:border-gold/60 hover:text-gold disabled:opacity-40 ${className}`}
      {...props}
    >
      {children}
    </button>
  );
}

/** Round glass control with an accessible label and a hover tooltip. */
export function IconButton({
  label,
  children,
  active = false,
  className = "",
  ...props
}: { label: string; children: ReactNode; active?: boolean } & ComponentProps<"button">) {
  return (
    <button
      aria-label={label}
      title={label}
      aria-pressed={active || undefined}
      className={`focus-ring grid size-11 place-items-center rounded-full transition ${
        active ? "bg-gold text-forest shadow-[0_0_20px_-4px_rgba(221,187,121,0.8)]" : "text-ivory/85 hover:bg-ivory/10 hover:text-ivory"
      } disabled:opacity-40 ${className}`}
      {...props}
    >
      {children}
    </button>
  );
}
