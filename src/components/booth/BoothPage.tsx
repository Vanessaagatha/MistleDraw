import { AnimatePresence, motion } from "framer-motion";
import { ArrowLeft, CameraOff, Hand, Images, Settings2, UserPlus } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { INKS, type InkId } from "../../config/palette";
import { cameraAlreadyGranted, useCamera } from "../../hooks/useCamera";
import { useCollab } from "../../hooks/useCollab";
import { useDrawingEngine } from "../../hooks/useDrawingEngine";
import { useHandTracking } from "../../hooks/useHandTracking";
import { useIdentity } from "../../hooks/useIdentity";
import { useShootSession } from "../../hooks/useShootSession";
import { useToasts } from "../../hooks/useToasts";
import { renderScene } from "../../lib/booth/scene";
import { FRAME_SIZE } from "../../lib/booth/strip";
import { StrokeStore } from "../../lib/drawing/strokeStore";
import type { DrawOp } from "../../lib/drawing/types";
import { Snowfall } from "../effects/Snowfall";
import { IconButton, PrimaryButton, SecondaryButton } from "../ui/Buttons";
import { StarMark } from "../ui/Logo";
import { Dialog } from "../studio/Dialog";
import { GestureCoach } from "../studio/GestureCoach";
import { InvitePanel } from "../studio/InvitePanel";
import { JoinDialog } from "../studio/JoinDialog";
import { ParticipantStack } from "../studio/Participants";
import { SettingsPanel, type StudioSettings } from "../studio/SettingsPanel";
import { Stage } from "../studio/Stage";
import { StudioMessage, type MessageKind } from "../studio/StudioMessage";
import { Toasts } from "../studio/Toasts";
import { TrackingStatus } from "../studio/TrackingStatus";
import { loadDrawingOn, loadShotCount, saveDrawingOn, saveShotCount, type ShotCount, type TimerSeconds } from "../../config/booth";
import { BoothControls } from "./BoothControls";
import { PrintOut } from "./PrintOut";
import { ShotTiles } from "./ShotTiles";

export function BoothPage({
  onHome,
  onAlbum,
  roomParam,
  openInvite = false,
  clearRoomParam,
}: {
  onHome: () => void;
  /** Opens My Album, or one album when an id is given. */
  onAlbum: (albumId?: string) => void;
  roomParam: string | null;
  /** Arrived from "Draw Together" in the main navigation: open the invite panel straight away. */
  openInvite?: boolean;
  clearRoomParam: () => void;
}) {
  // ---- camera + tracking
  const videoRef = useRef<HTMLVideoElement>(null);
  const camera = useCamera(videoRef);
  const [settings, setSettings] = useState<StudioSettings>({ mirror: true, smoothing: "medium", showSkeleton: false });
  // Air drawing can be switched off for a plain photobooth: hand tracking then pauses entirely.
  const [drawOn, setDrawOnState] = useState(loadDrawingOn);
  const setDrawOn = (on: boolean) => {
    setDrawOnState(on);
    saveDrawingOn(on);
  };
  const tracking = useHandTracking(videoRef, { running: camera.status === "active" && drawOn, smoothing: settings.smoothing });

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
  const [timer, setTimer] = useState<TimerSeconds>(3);
  const [shotCount, setShotCountState] = useState<ShotCount>(loadShotCount);
  const setShotCount = (n: ShotCount) => {
    setShotCountState(n);
    saveShotCount(n);
  };
  const color = INKS.find((i) => i.id === ink)?.color ?? INKS[0].color;
  const size = 14;

  useDrawingEngine({
    frameRef: tracking.frameRef,
    store,
    roomRef: collab.roomRef,
    author: identity.id,
    color,
    size,
    enabled: drawOn && camera.status === "active" && tracking.modelStatus === "ready",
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

  // ---- photo strip session
  const capture = useCallback(() => {
    const c = document.createElement("canvas");
    c.width = FRAME_SIZE.width;
    c.height = FRAME_SIZE.height;
    renderScene(c.getContext("2d")!, c.width, c.height, {
      video: videoRef.current,
      cameraActive: camera.status === "active",
      strokes: store.all(),
      mirror: settings.mirror,
    });
    return c;
  }, [camera.status, store, settings.mirror]);
  const shoot = useShootSession(capture);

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
      shoot.cancel();
      stop();
      setUserTurnedOff(true);
    } else enableCamera();
  };

  // ---- dialogs + collaboration flow
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [inviteOpen, setInviteOpen] = useState(openInvite && !roomParam);
  // Drop "?invite=1" from the address once used, so a reload doesn't reopen the panel.
  useEffect(() => {
    if (openInvite && !roomParam) clearRoomParam();
  }, [openInvite, roomParam, clearRoomParam]);
  const [confirmClear, setConfirmClear] = useState(false);
  const [joinDismissed, setJoinDismissed] = useState(false);
  const joinOpen = !!roomParam && !joinDismissed && collab.status !== "joined" && collab.status !== "ended";
  const inRoom = collab.status === "hosting" || collab.status === "joined";

  const prevStatus = useRef(collab.status);
  useEffect(() => {
    if (prevStatus.current !== "ended" && collab.status === "ended") {
      push(collab.endReason === "host-left" ? "The host ended the session. Your drawing stays here." : "Connection to the session was lost.", "warn");
      clearRoomParam();
    }
    if (prevStatus.current !== "joined" && collab.status === "joined") push("You joined the canvas ✨", "good");
    prevStatus.current = collab.status;
  }, [collab.status, collab.endReason, push, clearRoomParam]);

  const leaveRoom = () => {
    const wasHost = collab.role === "host";
    collab.leave();
    setInviteOpen(false);
    clearRoomParam();
    push(wasHost ? "Session ended. Your drawing stays here." : "You left the shared canvas.", "info");
  };

  // ---- what covers the frame
  let message: MessageKind | null = null;
  if (drawOn && tracking.modelStatus === "error") message = "model-error";
  else if (primed === false && camera.status === "idle") message = "primer";
  else if (camera.status !== "active" && camera.status !== "idle") message = camera.status;
  else if (drawOn && camera.status === "active" && tracking.modelStatus === "loading") message = "model-loading";
  const onMessageAction = message === "model-error" ? tracking.retryModel : enableCamera;
  const ready = drawOn && camera.status === "active" && tracking.modelStatus === "ready";
  const showHandHint = ready && tracking.status !== "tracking" && !message && !shoot.running;
  const printing = shoot.phase === "developing" || shoot.phase === "done";

  return (
    <div className="booth-stripes fixed inset-0 overflow-y-auto">
      <div className="pointer-events-none fixed inset-0">
        <Snowfall density={0.25} tone="light" />
      </div>

      <div className="relative z-10 mx-auto flex min-h-full max-w-6xl flex-col px-3 pb-4 pt-3 sm:px-6 sm:pt-5">
        {/* Header */}
        <header className="grid grid-cols-[auto_1fr_auto] items-center gap-2">
          {/* Compact navigation inside the booth: home and album, out of the way of the camera. */}
          <nav aria-label="Main" className="flex items-center gap-1.5 sm:gap-2">
            <SecondaryButton onClick={onHome} className="!px-3.5 !py-2" aria-label="Back to home">
              <ArrowLeft className="size-4" /> <span className="hidden sm:inline">Home</span>
            </SecondaryButton>
            <IconButton label="My Album" onClick={() => onAlbum()}>
              <Images className="size-5" />
            </IconButton>
          </nav>
          <h1 className="flex items-center justify-center gap-2 whitespace-nowrap text-center text-xl font-semibold text-berry min-[420px]:text-2xl sm:text-4xl">
            Strike a Pose <span className="hidden min-[420px]:inline-flex"><StarMark size={26} /></span>
          </h1>
          <div className="flex items-center justify-end gap-1.5 sm:gap-2">
            {inRoom && <ParticipantStack participants={collab.participants} onClick={() => setInviteOpen(true)} />}
            <button
              onClick={() => setInviteOpen(true)}
              className="focus-ring flex h-11 items-center gap-2 rounded-full border-2 border-ink/80 bg-paper-light px-3 text-sm font-semibold text-berry transition hover:-translate-y-0.5 sm:px-4"
              aria-label={inRoom ? "Session and invite link" : "Invite friends to draw together"}
            >
              <UserPlus className="size-5" />
              <span className="hidden md:inline">{inRoom ? (collab.role === "host" ? "Invite" : "Session") : "Draw together"}</span>
            </button>
            <IconButton label="Settings" onClick={() => setSettingsOpen(true)}>
              <Settings2 className="size-5" />
            </IconButton>
          </div>
        </header>

        {/* Camera frame + shot tiles */}
        <main className="flex flex-1 flex-col items-center justify-center gap-3 py-3 lg:flex-row lg:gap-6">
          <div
            className="relative aspect-[4/3] w-full overflow-hidden rounded-[28px] border-[3px] border-ink bg-forest shadow-[6px_6px_0_var(--color-ink)]"
            style={{ maxWidth: "min(100%, calc((100dvh - 15.5rem) * 4 / 3))" }}
            data-testid="booth-frame"
          >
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

            {/* Status + gesture guide */}
            <div className="absolute left-3 top-3 z-20">
              <TrackingStatus
                camera={camera.status}
                model={tracking.modelStatus}
                progress={tracking.modelProgress}
                tracking={tracking.status}
                gesture={tracking.gesture}
                drawingOff={!drawOn}
              />
            </div>
            {ready && !shoot.running && (
              <div className="absolute inset-x-0 bottom-3 z-20 hidden justify-center sm:flex">
                <GestureCoach gesture={tracking.gesture} status={tracking.status} />
              </div>
            )}

            <AnimatePresence>
              {showHandHint && (
                <motion.div
                  key="hand"
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  className="pointer-events-none absolute inset-0 z-10 grid place-items-center p-6 text-center"
                >
                  <div className="paper-soft rounded-3xl px-7 py-5">
                    <Hand className="mx-auto size-10 animate-float text-berry" strokeWidth={1.6} />
                    <p className="mt-2 text-2xl font-semibold">{tracking.status === "lost" ? "Where did your hand go?" : "Raise your hand"}</p>
                    <p className="mt-1 text-sm text-ink/70">Point your index finger to draw around yourself.</p>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>

            {/* Countdown, "Pose!", flash */}
            <AnimatePresence mode="wait">
              {shoot.phase === "countdown" && (
                <motion.div
                  key={`c${shoot.shot}-${shoot.count}`}
                  initial={{ opacity: 0, scale: 1.5 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={{ opacity: 0, scale: 0.6 }}
                  transition={{ duration: 0.3 }}
                  className="pointer-events-none absolute inset-0 z-30 grid place-items-center text-[9rem] font-semibold leading-none text-paper-light [text-shadow:4px_4px_0_var(--color-berry),0_0_30px_rgba(0,0,0,0.4)]"
                  data-testid="countdown"
                >
                  {shoot.count}
                </motion.div>
              )}
              {shoot.phase === "pose" && (
                <motion.div
                  key={`p${shoot.shot}`}
                  initial={{ opacity: 0, scale: 0.6, rotate: -8 }}
                  animate={{ opacity: 1, scale: 1, rotate: -4 }}
                  exit={{ opacity: 0 }}
                  className="hand pointer-events-none absolute inset-0 z-30 grid place-items-center text-8xl font-bold text-paper-light [text-shadow:4px_4px_0_var(--color-berry)]"
                >
                  Pose!
                </motion.div>
              )}
              {shoot.phase === "between" && (
                <motion.div
                  key={`b${shoot.shot}`}
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0 }}
                  className="pointer-events-none absolute inset-x-0 bottom-6 z-30 flex justify-center"
                >
                  <span className="paper rounded-full px-5 py-2 text-lg font-semibold">
                    Next pose! {shoot.shot + 2}/{shotCount}
                  </span>
                </motion.div>
              )}
            </AnimatePresence>
            {shoot.phase === "flash" && <div aria-hidden className="pointer-events-none absolute inset-0 z-40 bg-white/90" />}

            {/* Camera turned off on purpose */}
            {camera.status === "idle" && userTurnedOff && !message && (
              <div className="absolute inset-0 z-20 grid place-items-center p-4" data-testid="message-off">
                <div className="paper-soft flex items-center gap-3 rounded-full py-1.5 pl-4 pr-1.5 text-sm">
                  <CameraOff className="size-4 text-ink/70" />
                  Camera off — you can still watch
                  <button onClick={enableCamera} className="focus-ring rounded-full bg-berry px-3.5 py-1.5 text-xs font-semibold text-paper-light">
                    Turn camera on
                  </button>
                </div>
              </div>
            )}

            {/* Camera / tracking messages */}
            <AnimatePresence mode="wait">
              {message && (
                <motion.div key={message} className="absolute inset-0 z-30 grid place-items-center overflow-y-auto bg-ink/30 p-2">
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
          </div>

          <ShotTiles count={shotCount} onCount={setShotCount} shots={shoot.shots} current={shoot.shot} running={shoot.running} />
        </main>

        <footer className="pb-1">
          <BoothControls
            ink={ink}
            onInk={setInk}
            drawOn={drawOn}
            onDrawOn={setDrawOn}
            canUndo={canUndo}
            onUndo={undo}
            canClear={strokeCount > 0}
            onClear={() => setConfirmClear(true)}
            timer={timer}
            onTimer={setTimer}
            mirror={settings.mirror}
            onMirror={() => setSettings((s) => ({ ...s, mirror: !s.mirror }))}
            cameraOn={camera.status === "active" || camera.status === "requesting"}
            onToggleCamera={toggleCamera}
            canShoot={camera.status === "active"}
            running={shoot.running && !printing}
            onShoot={() => shoot.start(timer, shotCount)}
            onCancel={shoot.cancel}
          />
        </footer>
      </div>

      <PrintOut
        open={printing}
        strip={shoot.strip}
        frames={shotCount}
        style={shoot.style}
        onStyle={shoot.setStyle}
        onAgain={() => {
          shoot.cancel();
          shoot.start(timer, shotCount);
        }}
        onClose={shoot.cancel}
        onOpenAlbum={(id) => onAlbum(id)}
      />

      <Toasts toasts={toasts} />

      <Dialog open={confirmClear} onClose={() => setConfirmClear(false)} title="Clear the drawing?" testId="confirm-clear">
        <p className="mt-3 text-sm text-ink/70">
          {inRoom ? "This removes every stroke for everyone on the canvas." : "This removes every stroke. It can't be undone."}
        </p>
        <div className="mt-6 flex gap-3">
          <PrimaryButton
            onClick={() => {
              commit({ type: "clear" });
              setConfirmClear(false);
            }}
            className="flex-1 !py-2.5 !text-sm"
          >
            Clear drawing
          </PrimaryButton>
          <SecondaryButton onClick={() => setConfirmClear(false)}>Keep it</SecondaryButton>
        </div>
      </Dialog>

      <InvitePanel
        open={inviteOpen}
        onClose={() => setInviteOpen(false)}
        collab={collab}
        name={identity.name}
        onName={identity.setName}
        onHost={() => collab.host().catch(() => {})}
        onLeave={leaveRoom}
      />
      <JoinDialog
        open={joinOpen}
        collab={collab}
        name={identity.name}
        onName={identity.setName}
        onJoin={() => roomParam && collab.join(roomParam).catch(() => {})}
        onDismiss={() => {
          if (collab.status === "connecting") collab.leave();
          setJoinDismissed(true);
          clearRoomParam();
        }}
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
