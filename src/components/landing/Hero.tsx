import { motion } from "framer-motion";
import { ArrowDown, LockKeyhole, Sparkles } from "lucide-react";
import { GoldButton } from "../ui/Buttons";
import { Logo } from "../ui/Logo";
import { AirDrawDemo } from "./AirDrawDemo";

const rise = (delay: number) => ({
  initial: { opacity: 0, y: 24 },
  animate: { opacity: 1, y: 0 },
  transition: { duration: 0.9, delay, ease: [0.22, 1, 0.36, 1] as const },
});

export function Hero({ onStart }: { onStart: () => void }) {
  return (
    <section className="relative mx-auto flex min-h-[100svh] max-w-6xl flex-col px-5 pb-10 pt-24 sm:px-8">
      <motion.nav {...rise(0)} className="absolute inset-x-5 top-12 flex items-center justify-between sm:inset-x-8 sm:top-14">
        <Logo />
        <a href="#how" className="focus-ring rounded-full px-3 py-1.5 text-sm text-ivory/70 transition hover:text-gold">
          How it works
        </a>
      </motion.nav>

      <div className="grid flex-1 items-center gap-6 lg:grid-cols-[1.1fr_1fr] lg:gap-10">
        <div className="relative z-10 text-center lg:text-left">
          <motion.p {...rise(0.1)} className="mb-5 text-xs font-semibold uppercase tracking-[0.32em] text-frost/80">
            A Christmas art studio, conjured in the air
          </motion.p>
          <motion.h1 {...rise(0.2)} className="font-display text-7xl font-semibold leading-[0.9] tracking-tight sm:text-8xl lg:text-[8.5rem]">
            Mistle<em className="gold-text font-medium">Draw</em>
          </motion.h1>
          <motion.p {...rise(0.35)} className="mt-5 font-display text-3xl italic text-gold-soft sm:text-4xl">
            Draw Your Christmas Magic.
          </motion.p>
          <motion.p {...rise(0.45)} className="mx-auto mt-6 max-w-md text-base leading-relaxed text-ivory/75 lg:mx-0">
            Raise your hand to your webcam and paint glowing stars, garlands and wishes in the air around you — on your own or
            with friends. No mouse, no tablet, just one pointed finger.
          </motion.p>
          <motion.div {...rise(0.55)} className="mt-9 flex flex-col items-center gap-4 sm:flex-row lg:justify-start sm:justify-center">
            <GoldButton onClick={onStart}>
              <Sparkles className="size-5 transition-transform duration-500 group-hover:rotate-12 group-hover:scale-110" />
              Start Drawing
            </GoldButton>
            <a href="#how" className="focus-ring inline-flex items-center gap-1.5 rounded-full px-4 py-3 text-sm text-ivory/70 transition hover:text-ivory">
              See the gestures <ArrowDown className="size-4" />
            </a>
          </motion.div>
          <motion.p {...rise(0.65)} className="mx-auto mt-6 flex max-w-xs items-start justify-center gap-2 text-left text-xs text-ivory/50 sm:max-w-none lg:mx-0 lg:justify-start">
            <LockKeyhole className="mt-px size-3.5 shrink-0" />
            <span>Your camera never leaves your browser. No uploads, no account.</span>
          </motion.p>
        </div>

        <motion.div
          initial={{ opacity: 0, scale: 0.94 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ duration: 1.4, delay: 0.3, ease: [0.22, 1, 0.36, 1] }}
          className="relative mx-auto aspect-[32/38] w-full max-w-[22rem] lg:max-w-[26rem]"
        >
          <div aria-hidden className="absolute inset-[12%] rounded-full bg-gold/15 blur-3xl" />
          <AirDrawDemo />
        </motion.div>
      </div>
    </section>
  );
}
