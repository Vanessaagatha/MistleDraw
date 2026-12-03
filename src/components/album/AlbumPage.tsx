import { Camera, HardDrive } from "lucide-react";
import { useState } from "react";
import { loadStripThumbs } from "../../lib/booth/gallery";
import { Snowfall } from "../effects/Snowfall";
import { MainNav, type NavTarget } from "../ui/MainNav";
import { PrimaryButton } from "../ui/Buttons";

/** Tilts for the pinned strips, so the wall looks hand-hung rather than a grid of cards. */
const TILTS = [-3, 2, -1.5, 3, -2];

/**
 * My Album. For now it shows the small previews of your latest strips that this browser
 * already keeps. Full-size albums (on this device, then optionally in your account) come next.
 */
export function AlbumPage({ onGo }: { onGo: (to: NavTarget) => void }) {
  const [strips] = useState(loadStripThumbs);

  return (
    <div className="relative min-h-dvh overflow-hidden bg-paper pb-24 sm:pb-10">
      <div className="pointer-events-none fixed inset-0">
        <Snowfall density={0.25} tone="light" />
      </div>
      <MainNav current="album" onGo={onGo} />

      <main className="relative z-10 mx-auto max-w-4xl px-4 pt-8 sm:px-6 sm:pt-10">
        <p className="hand text-2xl font-semibold text-berry">my album</p>
        <h1 className="mt-1 text-3xl font-semibold text-ink sm:text-4xl">My Christmas Memories</h1>

        <p className="mt-3 flex max-w-xl items-start gap-2 text-sm text-ink/75">
          <HardDrive className="mt-0.5 size-4 shrink-0 text-frost-deep" />
          <span>
            These are small previews of your last {strips.length > 1 ? strips.length : "few"} strips, kept only in this browser. The full-size
            strip goes to your downloads when you press Download. Saving full photos into albums is coming soon.
          </span>
        </p>

        {strips.length === 0 ? (
          <section className="paper mx-auto mt-10 max-w-md rounded-[28px] px-6 py-8 text-center" data-testid="album-empty">
            <p className="hand text-3xl font-semibold text-ink">nothing pinned up yet</p>
            <p className="mt-2 text-ink/70">Step into the booth, strike a pose, and your strips will hang here.</p>
            <PrimaryButton onClick={() => onGo("booth")} className="mt-5">
              <Camera className="size-5" /> Enter the Booth
            </PrimaryButton>
          </section>
        ) : (
          <section aria-label="Your recent strips" className="mt-8">
            {/* A string of fairy lights the strips hang from */}
            <div aria-hidden className="mx-2 h-3 rounded-full border-b-2 border-dashed border-ink/40" />
            <ul className="-mt-1 flex flex-wrap justify-center gap-x-6 gap-y-8 sm:justify-start" data-testid="album-strips">
              {strips.map((src, i) => (
                <li key={i} className="flex flex-col items-center" style={{ transform: `rotate(${TILTS[i % TILTS.length]}deg)` }}>
                  <span aria-hidden className="h-4 w-2.5 rounded-sm border-2 border-ink bg-gold" />
                  <img
                    src={src}
                    alt={`Photo strip ${i + 1}`}
                    className="-mt-1 w-[104px] border-2 border-ink bg-paper-light shadow-[3px_3px_0_var(--color-ink)]"
                  />
                </li>
              ))}
            </ul>
          </section>
        )}
      </main>
    </div>
  );
}
