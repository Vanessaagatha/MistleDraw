import { AnimatePresence, motion } from "framer-motion";
import { SHOTS_PER_STRIP } from "../../lib/booth/strip";

/** The frame counter beside the camera: dashed slots that fill with each shot. */
export function ShotTiles({ shots, current, running }: { shots: string[]; current: number; running: boolean }) {
  return (
    <ol className="flex gap-2 lg:flex-col" aria-label="Strip frames" data-testid="shot-tiles">
      {Array.from({ length: SHOTS_PER_STRIP }, (_, i) => {
        const src = shots[i];
        const active = running && !src && i === current;
        return (
          <li
            key={i}
            className={`relative grid aspect-[4/3] w-16 place-items-center overflow-hidden rounded-xl border-2 sm:w-20 lg:w-24 ${
              src ? "border-ink" : active ? "border-dashed border-berry bg-berry/10" : "border-dashed border-ink/40 bg-paper-light/60"
            }`}
          >
            <AnimatePresence>
              {src ? (
                <motion.img
                  key="img"
                  src={src}
                  alt={`Frame ${i + 1}`}
                  initial={{ opacity: 0, scale: 1.3 }}
                  animate={{ opacity: 1, scale: 1 }}
                  className="absolute inset-0 h-full w-full object-cover"
                />
              ) : (
                <span className={`text-lg font-semibold ${active ? "text-berry" : "text-ink/40"}`}>{i + 1}</span>
              )}
            </AnimatePresence>
          </li>
        );
      })}
    </ol>
  );
}
