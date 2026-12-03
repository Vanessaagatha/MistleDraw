import { useState } from "react";
import { loadStripThumbs } from "../../lib/booth/gallery";
import { Snowfall } from "../effects/Snowfall";
import { DoodleBooth } from "./DoodleBooth";
import { InfoSheet, type InfoTab } from "./InfoSheet";

/** Home: a hand-drawn Christmas photobooth that draws itself, with an "enter" sign. */
export function BoothHome({ onEnter }: { onEnter: () => void }) {
  const [strips] = useState(loadStripThumbs);
  const [info, setInfo] = useState<InfoTab | null>(null);

  return (
    <div className="relative min-h-dvh overflow-hidden bg-paper">
      <div className="pointer-events-none fixed inset-0">
        <Snowfall density={0.35} tone="light" />
      </div>
      <main className="relative z-10 mx-auto flex min-h-dvh max-w-4xl flex-col items-center justify-center px-3 py-6 sm:px-6">
        <h1 className="sr-only">MistleDraw — Draw Your Christmas Magic</h1>
        <DoodleBooth strips={strips} onEnter={onEnter} />
        <nav aria-label="About MistleDraw" className="mt-4 flex flex-wrap items-center justify-center gap-x-8 gap-y-2">
          {(
            [
              ["how", "How it works"],
              ["together", "Draw together"],
              ["privacy", "Privacy"],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              onClick={() => setInfo(id)}
              className="hand focus-ring rounded-full px-2 text-2xl font-semibold text-ink/70 underline decoration-berry/60 decoration-wavy underline-offset-4 hover:text-berry"
            >
              {label}
            </button>
          ))}
        </nav>
      </main>
      <InfoSheet tab={info} onTab={setInfo} onClose={() => setInfo(null)} />
    </div>
  );
}
