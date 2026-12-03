import { ChristmasLights } from "../effects/ChristmasLights";
import { Snowfall } from "../effects/Snowfall";
import { Hero } from "./Hero";
import { HowItWorks } from "./HowItWorks";

export function LandingPage({ onStart }: { onStart: () => void }) {
  return (
    <div className="relative overflow-hidden">
      {/* Atmosphere: a warm glow behind the hero and a cool one below — light, not decoration. */}
      <div aria-hidden className="pointer-events-none absolute inset-0">
        <div className="absolute left-1/2 top-[-20vh] h-[80vh] w-[120vw] -translate-x-1/2 rounded-full bg-forest-light/70 blur-[120px]" />
        <div className="absolute right-[-10vw] top-[20vh] h-[50vh] w-[50vw] rounded-full bg-gold/10 blur-[140px]" />
      </div>
      <div className="fixed inset-0 z-0">
        <Snowfall density={0.9} />
      </div>
      <ChristmasLights className="z-20" />
      <main className="relative z-10">
        <Hero onStart={onStart} />
        <HowItWorks />
      </main>
    </div>
  );
}
