import { AnimatePresence, motion } from "framer-motion";
import type { Toast } from "../../hooks/useToasts";

export function Toasts({ toasts }: { toasts: Toast[] }) {
  return (
    <div aria-live="polite" className="pointer-events-none fixed inset-x-0 top-20 z-40 flex flex-col items-center gap-2 px-4 sm:top-24">
      <AnimatePresence>
        {toasts.map((t) => (
          <motion.div
            key={t.id}
            layout
            initial={{ opacity: 0, y: -12, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -8 }}
            className="paper-soft rounded-full px-4 py-2 text-sm"
            data-testid="toast"
          >
            <span className={t.tone === "good" ? "text-[#8FD4A8]" : t.tone === "warn" ? "text-berry" : "text-ink"}>{t.text}</span>
          </motion.div>
        ))}
      </AnimatePresence>
    </div>
  );
}
