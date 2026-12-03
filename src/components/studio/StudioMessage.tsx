import { motion } from "framer-motion";
import { Camera, CameraOff, Loader2, LockKeyhole, PlugZap, ShieldAlert, TriangleAlert, Unplug, Wand2, type LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import type { CameraStatus } from "../../hooks/useCamera";
import { GhostButton, GoldButton } from "../ui/Buttons";

export type MessageKind = Exclude<CameraStatus, "active"> | "primer" | "off" | "model-loading" | "model-error";

interface Copy {
  icon: LucideIcon;
  title: string;
  body: ReactNode;
  action?: string;
  spinning?: boolean;
}

const COPY: Record<MessageKind, Copy> = {
  primer: {
    icon: Wand2,
    title: "Let's light up your canvas",
    body: "MistleDraw uses your camera to follow your fingertip. Video is processed right here on your device and is never uploaded.",
    action: "Enable camera",
  },
  idle: { icon: Camera, title: "Camera is off", body: "Turn it on to start tracking your hand.", action: "Turn camera on" },
  off: { icon: CameraOff, title: "Camera is off", body: "Turn it back on whenever you're ready.", action: "Turn camera on" },
  requesting: {
    icon: Loader2,
    spinning: true,
    title: "Waiting for your camera",
    body: "If your browser asks, choose Allow. MistleDraw only uses the camera while you're in the studio.",
  },
  "model-loading": { icon: Loader2, spinning: true, title: "Preparing the magic", body: "Loading hand tracking…" },
  denied: {
    icon: ShieldAlert,
    title: "Camera access is blocked",
    body: (
      <>
        Click the camera icon in your browser's address bar (or open <em>Site settings</em>), set Camera to <b>Allow</b>, then
        try again.
      </>
    ),
    action: "Try again",
  },
  notfound: { icon: Unplug, title: "No camera found", body: "Connect a webcam, or check that it's switched on, then try again.", action: "Try again" },
  inuse: {
    icon: PlugZap,
    title: "Your camera is busy",
    body: "Another app or browser tab is using it. Close it (video calls are the usual suspect), then try again.",
    action: "Try again",
  },
  insecure: {
    icon: LockKeyhole,
    title: "A secure connection is needed",
    body: "Browsers only allow the camera on https:// or localhost. Open MistleDraw from a secure address.",
  },
  unsupported: { icon: CameraOff, title: "This browser can't use a camera", body: "Try the latest Chrome, Edge, Firefox or Safari." },
  ended: { icon: Unplug, title: "Camera disconnected", body: "Your camera stopped sending video. Reconnect it and try again.", action: "Try again" },
  error: { icon: TriangleAlert, title: "The camera couldn't start", body: "Something went wrong while opening your camera.", action: "Try again" },
  "model-error": { icon: TriangleAlert, title: "Hand tracking couldn't load", body: "Check your connection and try again.", action: "Try again" },
};

export function StudioMessage({
  kind,
  detail,
  progress,
  onAction,
  onHome,
}: {
  kind: MessageKind;
  detail?: string | null;
  progress?: number;
  onAction?: () => void;
  onHome: () => void;
}) {
  const c = COPY[kind];
  const Icon = c.icon;
  const blocking = kind !== "requesting" && kind !== "model-loading";
  return (
    <motion.div
      role={blocking ? "alertdialog" : "status"}
      aria-live="polite"
      data-testid={`message-${kind}`}
      initial={{ opacity: 0, y: 16, scale: 0.98 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={{ opacity: 0, y: -10 }}
      transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
      className="glass pointer-events-auto mx-4 w-full max-w-md rounded-3xl p-8 text-center"
    >
      <span className="mx-auto grid size-14 place-items-center rounded-full border border-gold/40 text-gold shadow-[0_0_30px_-8px_rgba(221,187,121,0.8)]">
        <Icon className={`size-6 ${c.spinning ? "animate-spin" : ""}`} strokeWidth={1.6} />
      </span>
      <h2 className="mt-5 font-display text-3xl font-semibold">{c.title}</h2>
      <p className="mt-3 text-sm leading-relaxed text-ivory/70">
        {kind === "model-loading" && progress !== undefined ? `Loading hand tracking… ${Math.round(progress * 100)}%` : c.body}
      </p>
      {kind === "model-loading" && progress !== undefined && (
        <div className="mx-auto mt-4 h-1 w-48 overflow-hidden rounded-full bg-ivory/10">
          <div className="h-full rounded-full bg-gold transition-[width]" style={{ width: `${Math.round(progress * 100)}%` }} />
        </div>
      )}
      {detail && <p className="mt-3 break-words text-xs text-ivory/40">Details: {detail}</p>}
      <div className="mt-7 flex flex-col items-center justify-center gap-3 sm:flex-row">
        {c.action && onAction && (
          <GoldButton onClick={onAction} className="!px-6 !py-3 !text-sm">
            {c.action}
          </GoldButton>
        )}
        {blocking && <GhostButton onClick={onHome}>Back home</GhostButton>}
      </div>
    </motion.div>
  );
}
