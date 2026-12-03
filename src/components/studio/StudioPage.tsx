import { AnimatePresence, motion } from "framer-motion";
import { ArrowLeft, CameraOff, Hand, Settings2, UserPlus } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { INKS, type InkId } from "../../config/palette";
import { cameraAlreadyGranted, useCamera } from "../../hooks/useCamera";
import { useCollab } from "../../hooks/useCollab";
import { useDrawingEngine } from "../../hooks/useDrawingEngine";
import { useHandTracking } from "../../hooks/useHandTracking";
import { useIdentity } from "../../hooks/useIdentity";
import { useToasts } from "../../hooks/useToasts";
import { captureSnapshot, downloadBlob } from "../../lib/drawing/snapshot";
import { StrokeStore } from "../../lib/drawing/strokeStore";
import type { DrawOp } from "../../lib/drawing/types";
import { ChristmasLights } from "../effects/ChristmasLights";
import { Snowfall } from "../effects/Snowfall";
import { GhostButton, GoldButton, IconButton } from "../ui/Buttons";
import { Logo } from "../ui/Logo";
import { Dialog } from "./Dialog";
import { GestureCoach } from "./GestureCoach";
import { InvitePanel } from "./InvitePanel";
import { JoinDialog } from "./JoinDialog";
import { ParticipantStack } from "./Participants";
import { SettingsPanel, type StudioSettings } from "./SettingsPanel";
import { Stage } from "./Stage";
import { StudioMessage, type MessageKind } from "./StudioMessage";
import { Toasts } from "./Toasts";
import { Toolbar } from "./Toolbar";
import { TrackingStatus } from "./TrackingStatus";

export function StudioPage({
  onHome,
  roomParam,
  clearRoomParam,
}: {
  onHome: () => void;
  roomParam: string | null;
  clearRoomParam: () => void;
}) {
  // ---- camera + tracking
  const videoRef = useRef<HTMLVideoElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const camera = useCamera(videoRef);
  const [settings, setSettings] = useState<StudioSettings>({ mirror: true, smoothing: "medium", showSkeleton: false });
  const tracking = useHandTracking(videoRef, { running: camera.status === "active", smoothing: settings.smoothing });

  // ---- drawing + collaboration
  const [store] = useState(() => new StrokeStore());
  const identity = useIdentity();
  const me = useMemo(
    () => ({ id: identity.id, name: identity.name || "Guest", color: identity.color }),
    [identity.id, identity.name, identity.color],
  );
  const { toasts, push } = useToasts();
  const collab = useCollab(me, store, push);
  const [ink, setInk] = useState<InkId>("gold");
  const [size, setSize] = useState(16);
  const color = INKS.find((i) => i.id === ink)?.color ?? "#DDBB79";
  const [countdown, setCountdown] = useState<number | null>(null);
  const [flash, setFlash] = useState(false);

  useDrawingEngine({
    frameRef: tracking.frameRef,
    store,
    roomRef: collab.roomRef,
    author: identity.id,
    color,
    size,
    enabled: camera.status === "active" && tracking.modelStatus === "ready" && countdown === null,
  });

  const subscribe = useCallback((fn: () => void) => store.subscribe(fn), [store]);
  useSyncExternalStore(subscribe, () => store.version);
  const strokeCount = store.count();
  const canUndo = !!store.lastBy(identity.id);

  const commit = useCallback(
    (op: DrawOp) => {
      store.apply(op);
      collab.roomRef.current?.sendOp(op);
    },
    [store, collab.roomRef],
  );

  const undo = useCallback(() => {
    const last = store.lastBy(identity.id);
    if (last) commit({ type: "remove", id: last.id });
  }, [store, identity.id, commit]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && !e.shiftKey && e.key.toLowerCase() === "z") {
        e.preventDefault();
        undo();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [undo]);

  // ---- camera permission flow
  const [primed, setPrimed] = useState<boolean | null>(null);
  const [userTurnedOff, setUserTurnedOff] = useState(false);
  const { start, stop } = camera;
  useEffect(() => {
    let cancelled = false;
    cameraAlreadyGranted().then((granted) => {
      if (cancelled) return;
      setPrimed(granted);
      if (granted) start();
    });
    return () => {
      cancelled = true;
    };
  }, [start]);

  const enableCamera = useCallback(() => {
    setPrimed(true);
    setUserTurnedOff(false);
    start(camera.deviceId);
  }, [start, camera.deviceId]);

  const toggleCamera = () => {
    if (camera.status === "active" || camera.status === "requesting") {
      stop();
      setUserTurnedOff(true);
    } else enableCamera();
  };

  // ---- dialogs
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [inviteOpen, setInviteOpen] = useState(false);
  const [confirmClear, setConfirmClear] = useState(false);
  const [joinDismissed, setJoinDismissed] = useState(false);
  const joinOpen = !!roomParam && !joinDismissed && collab.status !== "joined" && collab.status !== "ended";

  // Session ended for a guest: keep their drawing, tidy the URL.
  const prevStatus = useRef(collab.status);
  useEffect(() => {
    if (prevStatus.current !== "ended" && collab.status === "ended") {
      push(collab.endReason === "host-left" ? "The host ended the session. Your drawing stays here." : "Connection to the session was lost.", "warn");
      clearRoomParam();
    }
    if (prevStatus.current !== "joined" && collab.status === "joined") push("You joined the canvas ✨", "good");
    prevStatus.current = collab.status;
  }, [collab.status, collab.endReason, push, clearRoomParam]);

  const joinRoom = () => {
    if (roomParam) collab.join(roomParam).catch(() => {});
  };
  const dismissJoin = () => {
    if (collab.status === "connecting") collab.leave();
    setJoinDismissed(true);
    clearRoomParam();
  };
  const hostRoom = () => {
    collab.host().catch(() => {});
  };
  const leaveRoom = () => {
    const wasHost = collab.role === "host";
    collab.leave();
    setInviteOpen(false);
    clearRoomParam();
    push(wasHost ? "Session ended. Your drawing stays here." : "You left the shared canvas.", "info");
  };

  // ---- snapshot (3-2-1, flash, download)
  const takeSnapshot = () => {
    if (countdown !== null) return;
    setCountdown(3);
  };
  useEffect(() => {
    if (countdown === null) return;
    if (countdown > 0) {
      const id = setTimeout(() => setCountdown((c) => (c === null ? null : c - 1)), 800);
      return () => clearTimeout(id);
    }
    const stage = stageRef.current;
    captureSnapshot({
      video: videoRef.current,
      cameraActive: camera.status === "active",
      strokes: store.all(),
      mirror: settings.mirror,
      stageWidth: stage?.clientWidth ?? window.innerWidth,
      stageHeight: stage?.clientHeight ?? window.innerHeight,
    })
      .then((blob) => {
        const stamp = new Date().toISOString().slice(0, 16).replace(/[-:T]/g, "");
        downloadBlob(blob, `mistledraw-${stamp}.jpg`);
        push("Photo saved to your downloads 📸", "good");
      })
      .catch(() => push("Couldn't take the photo. Try again.", "warn"))
      .finally(() => {
        setFlash(true);
        setTimeout(() => setFlash(false), 450);
        setCountdown(null);
      });
  }, [countdown, camera.status, settings.mirror, store, push]);

  // ---- what covers the stage
  let message: MessageKind | null = null;
  if (tracking.modelStatus === "error") message = "model-error";
  else if (primed === false && camera.status === "idle") message = "primer";
  else if (camera.status !== "active" && camera.status !== "idle") message = camera.status;
  else if (camera.status === "active" && tracking.modelStatus === "loading") message = "model-loading";
  const onMessageAction = message === "model-error" ? tracking.retryModel : enableCamera;
  const ready = camera.status === "active" && tracking.modelStatus === "ready";
  const showHandHint = ready && tracking.status !== "tracking" && !message;
  const showFirstStrokeHint = ready && tracking.status === "tracking" && strokeCount === 0;
  const inRoom = collab.status === "hosting" || collab.status === "joined";

  return (
    <div ref={stageRef} className="fixed inset-0 overflow-hidden bg-forest">
      <Stage
        videoRef={videoRef}
        frameRef={tracking.frameRef}
        store={store}
        roomRef={collab.roomRef}
        cameraActive={camera.status === "active"}
        mirror={settings.mirror}
        color={color}
        size={size}
        showSkeleton={settings.showSkeleton}
      />
      {camera.status !== "active" && (
        <div aria-hidden className="pointer-events-none absolute inset-0">
          <div className="absolute left-1/2 top-1/2 h-[70vh] w-[90vw] -translate-x-1/2 -translate-y-1/2 rounded-full bg-forest-light/60 blur-[120px]" />
        </div>
      )}
      <Snowfall density={camera.status === "active" ? 0.25 : 0.4} className="opacity-80" />
      <ChristmasLights className="z-10 opacity-90" />

      {/* Top bar */}
      <header className="absolute inset-x-3 top-12 z-30 flex items-center justify-between gap-2 sm:inset-x-6 sm:top-14">
        <div className="flex items-center gap-3">
          <div className="glass flex items-center rounded-full p-0.5">
            <IconButton label="Back to home" onClick={onHome}>
              <ArrowLeft className="size-5" />
            </IconButton>
          </div>
          <div className="hidden md:block">
            <Logo />
          </div>
        </div>
        <div className="flex min-w-0 items-center gap-2">
          {inRoom && <ParticipantStack participants={collab.participants} onClick={() => setInviteOpen(true)} />}
          <button
            onClick={() => setInviteOpen(true)}
            className="focus-ring glass flex h-11 shrink-0 items-center gap-2 rounded-full px-3 text-sm font-semibold text-gold transition hover:bg-gold/15 sm:px-4"
            aria-label={inRoom ? "Session and invite link" : "Invite friends to draw together"}
          >
            <UserPlus className="size-5" />
            <span className="hidden sm:inline">{inRoom ? (collab.role === "host" ? "Invite" : "Session") : "Draw together"}</span>
          </button>
          {/* One status pill: under the bar on phones, inline from sm up */}
          <div className="absolute left-1/2 top-14 -translate-x-1/2 sm:static sm:min-w-0 sm:translate-x-0">
            <TrackingStatus
              camera={camera.status}
              model={tracking.modelStatus}
              progress={tracking.modelProgress}
              tracking={tracking.status}
              gesture={tracking.gesture}
            />
          </div>
          <div className="glass flex shrink-0 items-center rounded-full p-0.5">
            <IconButton label="Settings" onClick={() => setSettingsOpen(true)}>
              <Settings2 className="size-5" />
            </IconButton>
          </div>
        </div>
      </header>
      {/* Hints */}
      <AnimatePresence>
        {showHandHint && (
          <motion.div
            key="hand"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="pointer-events-none absolute inset-0 z-10 grid place-items-center p-6 text-center"
          >
            <div className="rounded-3xl bg-forest-deep/35 px-8 py-6 backdrop-blur-[2px]">
              <Hand className="mx-auto size-12 animate-float text-gold" strokeWidth={1.2} />
              <p className="mt-4 font-display text-3xl text-ivory">{tracking.status === "lost" ? "Where did your hand go?" : "Raise your hand"}</p>
              <p className="mt-2 text-sm text-ivory/70">Palm toward the camera, about an arm's length away.</p>
            </div>
          </motion.div>
        )}
        {showFirstStrokeHint && (
          <motion.p
            key="first"
            initial={{ opacity: 0, y: -8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            className="glass pointer-events-none absolute left-1/2 top-40 z-20 -translate-x-1/2 whitespace-nowrap rounded-full px-5 py-2.5 text-sm sm:top-32"
          >
            ☝️ Point your index finger and draw around yourself
          </motion.p>
        )}
      </AnimatePresence>

      {/* Camera / tracking messages */}
      <AnimatePresence mode="wait">
        {message && (
          <motion.div key={message} className="absolute inset-0 z-20 grid place-items-center bg-forest-deep/30">
            <StudioMessage
              kind={message}
              detail={message === "model-error" ? tracking.modelError : message === "error" ? camera.errorDetail : null}
              progress={tracking.modelProgress}
              onAction={onMessageAction}
              onHome={onHome}
            />
          </motion.div>
        )}
      </AnimatePresence>

      {/* Camera turned off on purpose: a small pill, so you can still watch the shared canvas */}
      <AnimatePresence>
        {camera.status === "idle" && userTurnedOff && !message && (
          <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 10 }}
            className="absolute inset-x-0 bottom-24 z-30 flex justify-center sm:bottom-28"
            data-testid="message-off"
          >
            <div className="glass flex items-center gap-3 rounded-full py-1.5 pl-4 pr-1.5 text-sm">
              <CameraOff className="size-4 text-ivory/60" />
              Camera off — you can still watch
              <button onClick={enableCamera} className="focus-ring rounded-full bg-gold px-3.5 py-1.5 text-xs font-semibold text-forest">
                Turn camera on
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Snapshot countdown + flash */}
      <AnimatePresence>
        {countdown !== null && countdown > 0 && (
          <motion.div
            key={countdown}
            initial={{ opacity: 0, scale: 1.4 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.7 }}
            transition={{ duration: 0.35 }}
            className="pointer-events-none absolute inset-0 z-40 grid place-items-center font-display text-[10rem] font-semibold text-gold drop-shadow-[0_0_40px_rgba(221,187,121,0.8)]"
          >
            {countdown}
          </motion.div>
        )}
      </AnimatePresence>
      {flash && <div aria-hidden className="pointer-events-none absolute inset-0 z-40 animate-[ping_0.45s_ease-out] bg-ivory/80" />}

      {/* Bottom: gesture coach + toolbar */}
      <div className="absolute bottom-6 left-6 z-30">
        <GestureCoach gesture={tracking.gesture} status={tracking.status} />
      </div>
      <div className="absolute inset-x-0 bottom-4 z-30 flex justify-center px-3 sm:bottom-6">
        <Toolbar
          ink={ink}
          onInk={setInk}
          size={size}
          onSize={setSize}
          canUndo={canUndo}
          onUndo={undo}
          canClear={strokeCount > 0}
          onClear={() => setConfirmClear(true)}
          onSnapshot={takeSnapshot}
          cameraOn={camera.status === "active" || camera.status === "requesting"}
          onToggleCamera={toggleCamera}
        />
      </div>

      <Toasts toasts={toasts} />

      <Dialog open={confirmClear} onClose={() => setConfirmClear(false)} title="Clear the canvas?" testId="confirm-clear">
        <p className="mt-3 text-sm text-ivory/70">
          {inRoom ? "This removes every stroke for everyone on the canvas." : "This removes every stroke. It can't be undone."}
        </p>
        <div className="mt-6 flex gap-3">
          <GoldButton
            onClick={() => {
              commit({ type: "clear" });
              setConfirmClear(false);
            }}
            className="flex-1 !bg-[#C8505B] !py-3 !text-sm !text-ivory"
          >
            Clear canvas
          </GoldButton>
          <GhostButton onClick={() => setConfirmClear(false)}>Keep it</GhostButton>
        </div>
      </Dialog>

      <InvitePanel
        open={inviteOpen}
        onClose={() => setInviteOpen(false)}
        collab={collab}
        name={identity.name}
        onName={identity.setName}
        onHost={hostRoom}
        onLeave={leaveRoom}
      />
      <JoinDialog
        open={joinOpen}
        collab={collab}
        name={identity.name}
        onName={identity.setName}
        onJoin={joinRoom}
        onDismiss={dismissJoin}
        hasDrawing={strokeCount > 0}
      />
      <SettingsPanel
        open={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        settings={settings}
        onChange={setSettings}
        devices={camera.devices}
        deviceId={camera.deviceId}
        onDevice={(id) => start(id)}
        statsRef={tracking.statsRef}
        delegate={tracking.delegate}
      />
    </div>
  );
}
