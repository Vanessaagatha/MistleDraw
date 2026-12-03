import { AnimatePresence, motion } from "framer-motion";
import { X } from "lucide-react";
import { useEffect, useState, type ReactNode, type RefObject } from "react";
import type { SmoothingLevel } from "../../config/vision";
import type { TrackingStats } from "../../lib/vision/types";
import { IconButton } from "../ui/Buttons";

export interface StudioSettings {
  mirror: boolean;
  smoothing: SmoothingLevel;
  showSkeleton: boolean;
}

function Toggle({ label, hint, checked, onChange }: { label: string; hint?: string; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <label className="flex cursor-pointer items-start justify-between gap-4 py-3">
      <span>
        <span className="block text-sm font-medium">{label}</span>
        {hint && <span className="mt-0.5 block text-xs text-ivory/55">{hint}</span>}
      </span>
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} className="peer sr-only" />
      <span className="relative mt-0.5 h-6 w-11 shrink-0 rounded-full bg-ivory/15 transition peer-checked:bg-gold peer-focus-visible:ring-2 peer-focus-visible:ring-gold after:absolute after:left-1 after:top-1 after:size-4 after:rounded-full after:bg-ivory after:transition peer-checked:after:translate-x-5 peer-checked:after:bg-forest" />
    </label>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="border-t border-ivory/10 pt-4">
      <h3 className="mb-1 text-[11px] font-semibold uppercase tracking-[0.2em] text-gold/80">{title}</h3>
      {children}
    </section>
  );
}

function LiveStats({ statsRef, delegate }: { statsRef: RefObject<TrackingStats>; delegate: string | null }) {
  const [stats, setStats] = useState<TrackingStats>({ fps: 0, inferenceMs: 0 });
  useEffect(() => {
    const id = setInterval(() => setStats({ ...statsRef.current }), 500);
    return () => clearInterval(id);
  }, [statsRef]);
  return (
    <dl className="grid grid-cols-3 gap-2 py-3 text-center">
      {[
        ["Tracking", `${stats.fps} fps`],
        ["Per frame", `${stats.inferenceMs.toFixed(1)} ms`],
        ["Runs on", delegate ?? "—"],
      ].map(([k, v]) => (
        <div key={k} className="rounded-xl bg-ivory/5 px-2 py-2.5">
          <dd className="text-sm font-semibold">{v}</dd>
          <dt className="text-[11px] text-ivory/55">{k}</dt>
        </div>
      ))}
    </dl>
  );
}

export function SettingsPanel({
  open,
  onClose,
  settings,
  onChange,
  devices,
  deviceId,
  onDevice,
  statsRef,
  delegate,
}: {
  open: boolean;
  onClose: () => void;
  settings: StudioSettings;
  onChange: (s: StudioSettings) => void;
  devices: MediaDeviceInfo[];
  deviceId: string | null;
  onDevice: (id: string) => void;
  statsRef: RefObject<TrackingStats>;
  delegate: string | null;
}) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  return (
    <AnimatePresence>
      {open && (
        <>
          <motion.div
            className="fixed inset-0 z-40 bg-forest-deep/40"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
          />
          <motion.aside
            role="dialog"
            aria-label="Studio settings"
            initial={{ x: "105%" }}
            animate={{ x: 0 }}
            exit={{ x: "105%" }}
            transition={{ type: "spring", stiffness: 320, damping: 34 }}
            className="glass fixed inset-y-3 right-3 z-50 flex w-[min(22rem,calc(100vw-1.5rem))] flex-col gap-4 overflow-y-auto rounded-3xl p-5"
          >
            <div className="flex items-center justify-between">
              <h2 className="font-display text-2xl font-semibold">Studio settings</h2>
              <IconButton label="Close settings" onClick={onClose}>
                <X className="size-5" />
              </IconButton>
            </div>

            <Section title="Camera">
              {devices.length > 1 ? (
                <label className="block py-3">
                  <span className="mb-1.5 block text-sm font-medium">Webcam</span>
                  <select
                    value={deviceId ?? ""}
                    onChange={(e) => onDevice(e.target.value)}
                    className="focus-ring w-full rounded-xl border border-ivory/15 bg-forest-deep px-3 py-2.5 text-sm"
                  >
                    {devices.map((d, i) => (
                      <option key={d.deviceId} value={d.deviceId}>
                        {d.label || `Camera ${i + 1}`}
                      </option>
                    ))}
                  </select>
                </label>
              ) : (
                <p className="py-3 text-sm text-ivory/60">{devices[0]?.label || "Using your default camera."}</p>
              )}
              <Toggle
                label="Mirror view"
                hint="Move right, cursor goes right — like a mirror."
                checked={settings.mirror}
                onChange={(mirror) => onChange({ ...settings, mirror })}
              />
            </Section>

            <Section title="Tracking">
              <div className="py-3">
                <span className="mb-2 block text-sm font-medium">Steadiness</span>
                <div role="radiogroup" aria-label="Steadiness" className="grid grid-cols-3 gap-1 rounded-full bg-ivory/5 p-1">
                  {(["low", "medium", "high"] as const).map((lvl) => (
                    <button
                      key={lvl}
                      role="radio"
                      aria-checked={settings.smoothing === lvl}
                      onClick={() => onChange({ ...settings, smoothing: lvl })}
                      className={`focus-ring rounded-full py-1.5 text-sm capitalize transition ${
                        settings.smoothing === lvl ? "bg-gold font-semibold text-forest" : "text-ivory/75 hover:text-ivory"
                      }`}
                    >
                      {lvl}
                    </button>
                  ))}
                </div>
                <span className="mt-2 block text-xs text-ivory/55">Higher is calmer; lower reacts faster.</span>
              </div>
              <Toggle
                label="Show hand skeleton"
                hint="Draws the 21 tracked points on the camera preview."
                checked={settings.showSkeleton}
                onChange={(showSkeleton) => onChange({ ...settings, showSkeleton })}
              />
              <LiveStats statsRef={statsRef} delegate={delegate} />
            </Section>

            <p className="mt-auto text-xs leading-relaxed text-ivory/45">
              Hand tracking runs entirely in this browser with MediaPipe. No video or images are uploaded or stored.
            </p>
          </motion.aside>
        </>
      )}
    </AnimatePresence>
  );
}
