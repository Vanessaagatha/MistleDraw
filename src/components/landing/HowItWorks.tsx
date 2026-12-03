import { motion } from "framer-motion";
import { Aperture, Camera, Hand, Pointer, ScanFace, Sparkles, Users, Wand2 } from "lucide-react";
import type { ReactNode } from "react";

const STEPS = [
  { icon: Camera, title: "Allow your camera", text: "Video is processed on your device and never uploaded." },
  { icon: Hand, title: "Raise one hand", text: "Stand an arm's length away, palm facing the screen, in good light." },
  { icon: Wand2, title: "Point and paint", text: "Glowing light trails follow the tip of your index finger." },
];

const GESTURES = [
  { icon: Pointer, name: "Point", text: "Index finger up paints glowing light." },
  { icon: Hand, name: "Open hand", text: "Open your hand to lift the brush and move freely." },
];

const FEATURES = [
  { icon: ScanFace, title: "Draw around yourself", text: "Your camera is the canvas. Crown yourself with stars, wrap your shoulders in garlands." },
  { icon: Users, title: "Draw with friends", text: "Send an invite link. Everyone draws live on the same canvas, each from their own camera." },
  { icon: Aperture, title: "Snap the moment", text: "A 3-2-1 countdown, a flash, and your festive photo is saved and ready to share." },
];

function Reveal({ children, delay = 0 }: { children: ReactNode; delay?: number }) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 28 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, margin: "-80px" }}
      transition={{ duration: 0.8, delay, ease: [0.22, 1, 0.36, 1] }}
    >
      {children}
    </motion.div>
  );
}

export function HowItWorks() {
  return (
    <section id="how" className="relative mx-auto max-w-6xl scroll-mt-10 px-5 py-24 sm:px-8">
      <Reveal>
        <p className="text-center text-xs font-semibold uppercase tracking-[0.32em] text-frost/80">How it works</p>
        <h2 className="mt-4 text-center font-display text-5xl font-semibold sm:text-6xl">
          Three steps to a little <em className="gold-text font-medium">magic</em>
        </h2>
      </Reveal>

      <ol className="mt-16 grid gap-12 md:grid-cols-3 md:gap-8">
        {STEPS.map((s, i) => (
          <li key={s.title}>
            <Reveal delay={i * 0.12}>
              <div className="flex flex-col items-center text-center">
                <span className="relative grid size-16 place-items-center rounded-full border border-gold/40 text-gold shadow-[0_0_40px_-10px_rgba(221,187,121,0.7)]">
                  <s.icon className="size-7" strokeWidth={1.5} />
                  <span className="absolute -right-1 -top-1 grid size-6 place-items-center rounded-full bg-berry text-xs font-bold text-ivory">
                    {i + 1}
                  </span>
                </span>
                <h3 className="mt-5 font-display text-2xl font-semibold">{s.title}</h3>
                <p className="mt-2 max-w-xs text-sm leading-relaxed text-ivory/65">{s.text}</p>
              </div>
            </Reveal>
          </li>
        ))}
      </ol>

      <Reveal delay={0.1}>
        <div className="mx-auto mt-24 max-w-4xl border-t border-gold/20 pt-16">
          <h2 className="text-center font-display text-4xl font-semibold sm:text-5xl">
            Speak in <em className="gold-text font-medium">gestures</em>
          </h2>
          <p className="mx-auto mt-3 max-w-md text-center text-sm text-ivory/60">
            The studio reads your hand pose live — a little guide in the corner shows what it sees.
          </p>
          <dl className="mx-auto mt-12 grid max-w-xl gap-10 sm:grid-cols-2">
            {GESTURES.map((g) => (
              <div key={g.name} className="text-center">
                <dt className="flex flex-col items-center gap-3">
                  <g.icon className="size-10 text-gold drop-shadow-[0_0_12px_rgba(221,187,121,0.6)]" strokeWidth={1.3} />
                  <span className="font-display text-2xl font-semibold">{g.name}</span>
                </dt>
                <dd className="mt-2 text-sm text-ivory/65">{g.text}</dd>
              </div>
            ))}
          </dl>
        </div>
      </Reveal>

      <Reveal delay={0.1}>
        <div className="mx-auto mt-24 max-w-5xl border-t border-gold/20 pt-16">
          <h2 className="text-center font-display text-4xl font-semibold sm:text-5xl">
            Made for <em className="gold-text font-medium">sharing</em>
          </h2>
          <ul className="mt-12 grid gap-10 md:grid-cols-3">
            {FEATURES.map((f) => (
              <li key={f.title} className="flex gap-4 md:flex-col md:items-center md:text-center">
                <f.icon className="size-9 shrink-0 text-frost drop-shadow-[0_0_12px_rgba(161,212,228,0.5)]" strokeWidth={1.3} />
                <div>
                  <h3 className="font-display text-2xl font-semibold">{f.title}</h3>
                  <p className="mt-1.5 text-sm leading-relaxed text-ivory/65">{f.text}</p>
                </div>
              </li>
            ))}
          </ul>
        </div>
      </Reveal>

      <Reveal>
        <p className="mt-24 flex items-center justify-center gap-2 text-center text-xs text-ivory/45">
          <Sparkles className="size-3.5 text-gold/70" />
          Best on a laptop or desktop webcam, in a well-lit room. Hand tracking by MediaPipe, running entirely in your browser.
        </p>
      </Reveal>
    </section>
  );
}
