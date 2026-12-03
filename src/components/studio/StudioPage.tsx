import { AnimatePresence, motion } from "framer-motion";
import { ArrowLeft, Hand, Settings2 } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { INKS, type InkId } from "../../config/palette";
import { cameraAlreadyGranted, useCamera } from "../../hooks/useCamera";
import { useHandTracking } from "../../hooks/useHandTracking";
import { Snowfall } from "../effects/Snowfall";
import { IconButton } from "../ui/Buttons";
import { Logo } from "../ui/Logo";
import { CameraPreview } from "./CameraPreview";
import { DrawingCanvas } from "./DrawingCanvas";
import { SettingsPanel, type StudioSettings } from "./SettingsPanel";
import { StudioMessage, type MessageKind } from "./StudioMessage";
import { Toolbar } from "./Toolbar";
import { TrackingStatus } from "./TrackingStatus";

export function StudioPage({ onHome }: { onHome: () => void }) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const camera = useCamera(videoRef);
  const [settings, setSettings] = useState<StudioSettings>({ mirror: true, smoothing: "medium", showSkeleton: true });
  const tracking = useHandTracking(videoRef, { running: camera.status === "active", smoothing: settings.smoothing });

  const [primed, setPrimed] = useState<boolean | null>(null); // null = still checking permission
  const [userTurnedOff, setUserTurnedOff] = useState(false);
  const [ink, setInk] = useState<InkId>("gold");
  const [size, setSize] = useState(18);
  const [previewVisible, setPreviewVisible] = useState(true);
  const [settingsOpen, setSettingsOpen] = useState(false);

  const { start, stop } = camera;

  // If the camera was already allowed, start right away; otherwise explain first.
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
    } else {
      enableCamera();
    }
  };

  // Which (if any) message covers the canvas.
  let message: MessageKind | null = null;
  if (tracking.modelStatus === "error") message = "model-error";
  else if (primed === false && camera.status === "idle") message = "primer";
  else if (camera.status === "idle" && userTurnedOff) message = "off";
  else if (camera.status !== "active" && camera.status !== "idle") message = camera.status;
  else if (camera.status === "active" && tracking.modelStatus === "loading") message = "model-loading";

  const onMessageAction = message === "model-error" ? tracking.retryModel : enableCamera;
  const color = INKS.find((i) => i.id === ink)?.color ?? "#DDBB79";
  const showHint = camera.status === "active" && tracking.modelStatus === "ready" && tracking.status !== "tracking";

  return (
    <div className="fixed inset-0 overflow-hidden bg-forest">
      <div aria-hidden className="pointer-events-none absolute inset-0">
        <div className="absolute left-1/2 top-1/2 h-[70vh] w-[90vw] -translate-x-1/2 -translate-y-1/2 rounded-full bg-forest-light/60 blur-[120px]" />
      </div>
      <Snowfall density={0.35} />

      {/* Header */}
      <header className="absolute inset-x-3 top-3 z-30 flex items-center justify-between gap-3 sm:inset-x-6 sm:top-5">
        <div className="glass flex items-center rounded-full p-0.5">
          <IconButton label="Back to home" onClick={onHome}>
            <ArrowLeft className="size-5" />
          </IconButton>
        </div>
        <div className="hidden md:block">
          <Logo />
        </div>
        <div className="flex items-center gap-2">
          <TrackingStatus
            camera={camera.status}
            model={tracking.modelStatus}
            progress={tracking.modelProgress}
            tracking={tracking.status}
            gesture={tracking.gesture}
          />
          <div className="glass flex items-center rounded-full p-0.5">
            <IconButton label="Settings" onClick={() => setSettingsOpen(true)}>
              <Settings2 className="size-5" />
            </IconButton>
          </div>
        </div>
      </header>

      {/* Canvas stage */}
      <main className="absolute inset-x-3 bottom-24 top-[4.75rem] z-10 sm:inset-x-6 sm:bottom-28 sm:top-[5.5rem]">
        <div className="relative h-full w-full overflow-hidden rounded-[2rem] border border-ivory/10 bg-forest-deep/45 shadow-[inset_0_0_120px_rgba(0,0,0,0.45)]">
          <DrawingCanvas frameRef={tracking.frameRef} mirror={settings.mirror} color={color} size={size} />

          <AnimatePresence>
            {showHint && (
              <motion.div
                key="hint"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                className="pointer-events-none absolute inset-0 grid place-items-center p-6 text-center"
              >
                <div>
                  <Hand className="mx-auto size-12 animate-float text-gold/70" strokeWidth={1.2} />
                  <p className="mt-4 font-display text-3xl text-ivory/80">
                    {tracking.status === "lost" ? "Where did your hand go?" : "Raise your hand"}
                  </p>
                  <p className="mt-2 text-sm text-ivory/50">Palm toward the camera, then point with your index finger.</p>
                </div>
              </motion.div>
            )}
          </AnimatePresence>

          <AnimatePresence mode="wait">
            {message && (
              <motion.div key={message} className="absolute inset-0 z-20 grid place-items-center bg-forest-deep/40 backdrop-blur-[2px]">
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

          <div className="absolute bottom-3 right-3 z-10 sm:bottom-4 sm:right-4">
            <CameraPreview
              videoRef={videoRef}
              frameRef={tracking.frameRef}
              active={camera.status === "active"}
              mirror={settings.mirror}
              showSkeleton={settings.showSkeleton}
              visible={previewVisible}
            />
          </div>
        </div>
      </main>

      {/* Toolbar */}
      <div className="absolute inset-x-0 bottom-4 z-30 flex justify-center px-3 sm:bottom-6">
        <Toolbar
          ink={ink}
          onInk={setInk}
          size={size}
          onSize={setSize}
          cameraOn={camera.status === "active" || camera.status === "requesting"}
          onToggleCamera={toggleCamera}
          previewVisible={previewVisible}
          onTogglePreview={() => setPreviewVisible((v) => !v)}
        />
      </div>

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
