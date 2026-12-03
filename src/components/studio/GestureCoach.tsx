import { Hand, Pointer } from "lucide-react";
import type { Gesture, TrackingStatus } from "../../lib/vision/types";

/** Compact live gesture guide inside the camera frame: lights up the gesture it sees right now. */
export function GestureCoach({ gesture, status }: { gesture: Gesture; status: TrackingStatus }) {
  const tracking = status === "tracking";
  const drawing = tracking && gesture === "point";
  const lifted = tracking && gesture !== "point";
  const chip = (active: boolean) =>
    `flex items-center gap-1.5 rounded-full px-3 py-1.5 transition-all duration-300 ${
      active ? "bg-berry text-paper-light shadow-[0_0_18px_-2px_color-mix(in_srgb,var(--color-berry-light)_80%,transparent)]" : "text-ink/70"
    }`;
  return (
    <div className="paper-soft flex items-center gap-1 rounded-full p-1 text-xs font-medium sm:text-sm" aria-label="Gesture guide" data-testid="gesture-coach">
      <span className={chip(drawing)}>
        <Pointer className="size-4" strokeWidth={2} /> point to draw
      </span>
      <span className={chip(lifted)}>
        <Hand className="size-4" strokeWidth={2} /> open hand to lift
      </span>
    </div>
  );
}
