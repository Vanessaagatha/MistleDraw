import { motion } from "framer-motion";
import type { ComponentProps, ReactNode } from "react";

/** Main action: Christmas red with an inked outline and a little offset shadow, like a sticker. */
export function PrimaryButton({ children, className = "", ...props }: ComponentProps<typeof motion.button>) {
  return (
    <motion.button
      whileHover={{ y: -2 }}
      whileTap={{ y: 1, scale: 0.98 }}
      transition={{ type: "spring", stiffness: 500, damping: 25 }}
      className={`focus-ring inline-flex items-center justify-center gap-2 rounded-full border-2 border-ink bg-berry px-6 py-3 text-base font-semibold text-paper-light shadow-[3px_3px_0_var(--color-ink)] transition-shadow hover:shadow-[4px_5px_0_var(--color-ink)] disabled:pointer-events-none disabled:opacity-45 ${className}`}
      {...props}
    >
      {children}
    </motion.button>
  );
}

export function SecondaryButton({ children, className = "", ...props }: ComponentProps<"button">) {
  return (
    <button
      className={`focus-ring inline-flex items-center justify-center gap-2 rounded-full border-2 border-ink/80 bg-paper-light px-5 py-2.5 text-sm font-medium text-ink transition hover:-translate-y-0.5 hover:bg-white disabled:opacity-40 ${className}`}
      {...props}
    >
      {children}
    </button>
  );
}

/** Round inked control with an accessible label and a hover tooltip. */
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
      className={`focus-ring grid size-11 shrink-0 place-items-center rounded-full border-2 transition ${
        active ? "border-ink bg-ink text-paper-light" : "border-ink/70 bg-paper-light text-ink hover:-translate-y-0.5 hover:bg-white"
      } disabled:pointer-events-none disabled:opacity-35 ${className}`}
      {...props}
    >
      {children}
    </button>
  );
}
