import { motion } from "framer-motion";

/** Red velvet curtains that sweep closed and open between the doodle booth and the booth interior. */
export function Curtains({ state }: { state: "closed" | "open" }) {
  const panel = (side: "left" | "right") => (
    <motion.div
      aria-hidden
      initial={false}
      animate={{ x: state === "closed" ? "0%" : side === "left" ? "-102%" : "102%" }}
      transition={{ duration: 0.65, ease: [0.65, 0, 0.35, 1] }}
      className={`absolute inset-y-0 w-1/2 border-ink ${side === "left" ? "left-0 border-r-[3px]" : "right-0 border-l-[3px]"}`}
      style={{
        background:
          "repeating-linear-gradient(90deg, var(--color-berry) 0 28px, var(--color-berry-deep) 28px 34px, var(--color-berry-light) 34px 60px, var(--color-berry-deep) 60px 64px)",
        boxShadow: "inset 0 -40px 60px rgba(0,0,0,0.25)",
      }}
    />
  );
  return (
    <div className="pointer-events-none fixed inset-0 z-[60] overflow-hidden">
      {panel("left")}
      {panel("right")}
    </div>
  );
}
