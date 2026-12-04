import { COLORS } from "../../config/palette";
import { AnimatePresence, motion } from "framer-motion";
import { Download, RotateCcw, Share2 } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import type { PrintedStrip } from "../../hooks/useShootSession";
import { STRIP_STYLES, type StripStyle } from "../../config/booth";
import { downloadBlob } from "../../lib/booth/scene";
import { SecondaryButton } from "../ui/Buttons";
import { SaveToAlbum } from "./SaveToAlbum";

const fileName = () => `mistledraw-strip-${new Date().toISOString().slice(0, 16).replace(/[-:T]/g, "")}.jpg`;

/** The strip "prints" out of a doodle slot and develops, then can be downloaded or shared. */
export function PrintOut({
  open,
  strip,
  frames,
  style,
  onStyle,
  onAgain,
  onClose,
  onOpenAlbum,
}: {
  open: boolean;
  strip: PrintedStrip | null;
  frames: number;
  style: StripStyle;
  onStyle: (style: StripStyle) => void;
  onAgain: () => void;
  onClose: () => void;
  onOpenAlbum: (albumId: string) => void;
}) {
  // Each new strip develops again: remember which strip has finished developing.
  const [developedUrl, setDevelopedUrl] = useState<string | null>(null);
  const developed = !!strip && (strip.restyled || developedUrl === strip.url);
  const restyling = !!strip && strip.style !== style;
  const canShare = useMemo(() => {
    if (!strip || typeof navigator.canShare !== "function") return false;
    return navigator.canShare({ files: [new File([strip.blob], "strip.jpg", { type: "image/jpeg" })] });
  }, [strip]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  const share = async () => {
    if (!strip) return;
    const file = new File([strip.blob], fileName(), { type: "image/jpeg" });
    try {
      await navigator.share({ files: [file], title: "My MistleDraw strip", text: "Drawn with Christmas magic ✦ MistleDraw" });
    } catch {
      /* the user closed the share sheet */
    }
  };

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          className="fixed inset-0 z-50 overflow-y-auto bg-ink/45 backdrop-blur-sm"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          role="dialog"
          aria-modal="true"
          aria-label="Your photo strip"
          data-testid="printout"
        >
          <div className="flex min-h-full flex-col items-center justify-center gap-6 px-4 py-10 lg:flex-row lg:gap-16">
            {/* Printer + strip */}
            <div className="flex flex-col items-center">
              <svg viewBox="0 0 300 70" className="relative z-10 w-[17rem]" aria-hidden>
                <rect x="4" y="4" width="292" height="52" rx="12" fill={COLORS.paperLight} stroke={COLORS.ink} strokeWidth="3" />
                <rect x="58" y="40" width="184" height="8" rx="4" fill={COLORS.ink} />
                <circle cx="30" cy="24" r="7" fill={strip ? COLORS.mint : COLORS.berryLight} stroke={COLORS.ink} strokeWidth="2" className={strip ? "" : "animate-twinkle"} />
                <text x="150" y="31" textAnchor="middle" fill={COLORS.ink} style={{ font: "600 22px Caveat, cursive" }}>
                  {strip ? "fresh from the booth!" : "printing…"}
                </text>
              </svg>
              <div className="-mt-[22px] w-[13rem] overflow-hidden pt-[2px] sm:w-[14.5rem]">
                {strip ? (
                  <motion.img
                    key={strip.url}
                    src={strip.url}
                    alt="Your MistleDraw photo strip"
                    data-testid="strip-image"
                    initial={strip.restyled ? { y: "0%", opacity: 0.4 } : { y: "-100%" }}
                    animate={strip.restyled ? { y: "0%", opacity: 1 } : { y: ["-100%", "-62%", "-58%", "-20%", "-16%", "0%"] }}
                    transition={strip.restyled ? { duration: 0.35 } : { duration: 2.6, times: [0, 0.3, 0.4, 0.7, 0.8, 1], ease: "easeInOut" }}
                    onAnimationComplete={() => setDevelopedUrl(strip.url)}
                    className="block w-full border-2 border-ink shadow-[4px_4px_0_var(--color-ink)]"
                    style={{
                      filter: developed ? "none" : "sepia(0.85) saturate(0.4) brightness(1.25) contrast(0.8) blur(0.6px)",
                      transition: "filter 2.4s ease",
                      aspectRatio: `${strip.width} / ${strip.height}`,
                      maxHeight: "68vh",
                      objectFit: "contain",
                    }}
                  />
                ) : (
                  <div className="h-40" />
                )}
              </div>
            </div>

            {/* Actions */}
            <motion.div
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: strip ? 1 : 0, y: strip ? 0 : 12 }}
              transition={{ delay: strip ? 1.8 : 0 }}
              className="paper w-full max-w-xs rounded-3xl p-6 text-center lg:text-left"
            >
              <p className="hand text-4xl font-bold leading-none text-berry">Your strip is ready!</p>
              <p className="mt-2 text-sm text-ink/70">{frames === 3 ? "Three" : "Four"} frames of Christmas magic. Save it, share it, or strike another pose.</p>
              <div role="radiogroup" aria-label="Strip style" className="paper-soft mt-4 grid grid-cols-2 rounded-full p-1">
                {STRIP_STYLES.map((s) => (
                  <button
                    key={s}
                    role="radio"
                    aria-checked={style === s}
                    onClick={() => onStyle(s)}
                    className={`focus-ring rounded-full py-1.5 text-sm font-semibold transition ${style === s ? "bg-ink text-paper-light" : "text-ink/70 hover:text-ink"}`}
                  >
                    {s === "original" ? "Original" : "✎ Doodle"}
                  </button>
                ))}
              </div>
              <p className="mt-1.5 text-xs text-ink/70" aria-live="polite">
                {restyling ? "Drawing your doodle…" : style === "doodle" ? "Drawn on this device: your photos aren't sent anywhere." : " "}
              </p>
              <div className="mt-3 flex flex-col gap-2.5">
                <SaveToAlbum key={strip?.url ?? "none"} strip={strip} onOpenAlbum={onOpenAlbum} />
                <SecondaryButton onClick={() => strip && downloadBlob(strip.blob, fileName())} disabled={!strip} className="w-full">
                  <Download className="size-4" /> Download strip
                </SecondaryButton>
                {canShare && (
                  <SecondaryButton onClick={share} className="w-full">
                    <Share2 className="size-4" /> Share
                  </SecondaryButton>
                )}
                <SecondaryButton onClick={onAgain} className="w-full">
                  <RotateCcw className="size-4" /> Take another
                </SecondaryButton>
                <button onClick={onClose} className="focus-ring mt-1 rounded-full py-1.5 text-sm text-ink/70 underline-offset-4 hover:underline">
                  Back to the booth
                </button>
              </div>
            </motion.div>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
