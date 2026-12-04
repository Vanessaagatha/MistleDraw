import type { CameraStatus } from "../../hooks/useCamera";
import type { ModelStatus } from "../../hooks/useHandTracking";
import type { Gesture, TrackingStatus as Status } from "../../lib/vision/types";

const GESTURE_LABEL: Record<Gesture, string> = {
  point: "Pointing",
  open: "Open palm",
  pinch: "Pinch",
  fist: "Fist",
  unknown: "Hand found",
};

type Tone = "idle" | "busy" | "search" | "good" | "warn" | "bad";

const DOT: Record<Tone, string> = {
  idle: "bg-ink/30",
  busy: "bg-gold animate-pulse",
  search: "bg-frost animate-pulse",
  good: "bg-mint shadow-[0_0_10px_var(--color-mint)]",
  warn: "bg-gold",
  bad: "bg-berry shadow-[0_0_10px_var(--color-berry)]",
};

function describeStatus(
  camera: CameraStatus,
  model: ModelStatus,
  progress: number,
  tracking: Status,
  gesture: Gesture,
  drawingOff: boolean,
): { tone: Tone; text: string } {
  if (drawingOff) {
    if (camera === "active") return { tone: "idle", text: "Drawing off · photos only" };
    if (camera === "requesting") return { tone: "busy", text: "Waiting for camera" };
    return { tone: camera === "idle" ? "idle" : "bad", text: camera === "idle" ? "Camera off" : "Camera problem" };
  }
  if (model === "error") return { tone: "bad", text: "Tracking unavailable" };
  if (camera === "requesting") return { tone: "busy", text: "Waiting for camera" };
  if (camera !== "active") return { tone: camera === "idle" ? "idle" : "bad", text: camera === "idle" ? "Camera off" : "Camera problem" };
  if (model === "loading") return { tone: "busy", text: `Loading hand magic ${Math.round(progress * 100)}%` };
  if (tracking === "tracking") return { tone: "good", text: `Tracking · ${GESTURE_LABEL[gesture]}` };
  if (tracking === "lost") return { tone: "warn", text: "Hand lost — bring it back" };
  return { tone: "search", text: "Show your hand" };
}

export function TrackingStatus(props: {
  camera: CameraStatus;
  model: ModelStatus;
  progress: number;
  tracking: Status;
  gesture: Gesture;
  drawingOff?: boolean;
}) {
  const { tone, text } = describeStatus(props.camera, props.model, props.progress, props.tracking, props.gesture, !!props.drawingOff);
  return (
    <div role="status" aria-live="polite" data-testid="tracking-status" className="paper-soft flex h-11 items-center gap-2.5 rounded-full px-4 text-sm font-medium">
      <span className={`size-2.5 shrink-0 rounded-full ${DOT[tone]}`} />
      <span className="whitespace-nowrap">{text}</span>
    </div>
  );
}
