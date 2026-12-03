import { Hand, Pointer } from "lucide-react";
import type { Gesture, TrackingStatus } from "../../lib/vision/types";

/** Live gesture guide: shows which gesture the camera sees right now, and what it does. */
export function GestureCoach({ gesture, status }: { gesture: Gesture; status: TrackingStatus }) {
  const tracking = status === "tracking";
  const drawing = tracking && gesture === "point";
  const lifted = tracking && gesture !== "point";
  const row = (active: boolean) =>
    `flex items-center gap-3 rounded-2xl px-3 py-2 transition-all duration-300 ${
      active ? "bg-gold/15 text-ivory shadow-[0_0_24px_-6px_rgba(221,187,121,0.7)]" : "text-ivory/55"
    }`;
  return (
    <div className="glass hidden w-56 flex-col gap-1 rounded-3xl p-2 lg:flex" aria-label="Gesture guide" data-testid="gesture-coach">
      <div className={row(drawing)}>
        <Pointer className={`size-6 shrink-0 ${drawing ? "text-gold" : ""}`} strokeWidth={1.5} />
        <span className="text-sm leading-tight">
          <b className="block font-semibold">Point to draw</b>
          <span className="text-xs opacity-75">Index finger up</span>
        </span>
      </div>
      <div className={row(lifted)}>
        <Hand className={`size-6 shrink-0 ${lifted ? "text-gold" : ""}`} strokeWidth={1.5} />
        <span className="text-sm leading-tight">
          <b className="block font-semibold">Open hand to lift</b>
          <span className="text-xs opacity-75">Move without drawing</span>
        </span>
      </div>
    </div>
  );
}
