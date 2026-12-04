import { AnimatePresence, motion } from "framer-motion";
import { SHOT_COUNTS, type ShotCount } from "../../config/booth";

/** The frame counter beside the camera: a 3/4 shots switch, then dashed slots that fill with each shot. */
export function ShotTiles({
  count,
  onCount,
  shots,
  current,
  running,
}: {
  count: ShotCount;
  onCount: (n: ShotCount) => void;
  shots: string[];
  current: number;
  running: boolean;
}) {
  return (
    <div className="flex items-center gap-2 lg:flex-col">
      <div role="radiogroup" aria-label="Photos per strip" className="paper-soft flex shrink-0 items-center rounded-full p-0.5 lg:flex-col lg:rounded-2xl">
        <span className="px-2 text-[10px] font-semibold uppercase tracking-[0.18em] text-ink/70 lg:pt-1">Shots</span>
        {SHOT_COUNTS.map((n) => (
          <button
            key={n}
            role="radio"
            aria-checked={count === n}
            aria-label={`${n} photos`}
            disabled={running}
            onClick={() => onCount(n)}
            className={`focus-ring rounded-full px-3 py-1 text-sm font-semibold transition disabled:opacity-50 ${
              count === n ? "bg-berry text-paper-light" : "text-ink/70 hover:text-ink"
            }`}
          >
            {n}
          </button>
        ))}
      </div>
      <ol className="flex gap-2 lg:flex-col" aria-label="Strip frames" data-testid="shot-tiles">
        {Array.from({ length: count }, (_, i) => {
          const src = shots[i];
          const active = running && !src && i === current;
          return (
            <motion.li
              key={i}
              layout
              initial={{ opacity: 0, scale: 0.8 }}
              animate={{ opacity: 1, scale: 1 }}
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
                  <span className={`text-lg font-semibold ${active ? "text-berry" : "text-ink/70"}`}>{i + 1}</span>
                )}
              </AnimatePresence>
            </motion.li>
          );
        })}
      </ol>
    </div>
  );
}
