import { Camera, CameraOff, FlipHorizontal2, PenLine, PenOff, Trash2, Undo2, X } from "lucide-react";
import { INKS, type InkId } from "../../config/palette";
import { TIMERS, type TimerSeconds } from "../../config/booth";
import { IconButton } from "../ui/Buttons";

/** Bottom controls: ink tools on the left, the big shutter in the middle, timer and camera on the right. */
export function BoothControls(props: {
  ink: InkId;
  onInk: (id: InkId) => void;
  drawOn: boolean;
  onDrawOn: (on: boolean) => void;
  canUndo: boolean;
  onUndo: () => void;
  canClear: boolean;
  onClear: () => void;
  timer: TimerSeconds;
  onTimer: (t: TimerSeconds) => void;
  mirror: boolean;
  onMirror: () => void;
  cameraOn: boolean;
  onToggleCamera: () => void;
  canShoot: boolean;
  running: boolean;
  onShoot: () => void;
  onCancel: () => void;
}) {
  // Air-drawing switch + ink colours. With drawing off, the colours make way for a short note.
  const swatches = (cls: string) => (
    <div className={`paper-soft items-center gap-0.5 rounded-full px-1 py-0.5 ${cls}`}>
      <button
        role="switch"
        aria-checked={props.drawOn}
        aria-label="Air drawing"
        title={props.drawOn ? "Air drawing is on: turn it off for plain photos" : "Air drawing is off: turn it on to draw with your finger"}
        onClick={() => props.onDrawOn(!props.drawOn)}
        data-testid="draw-toggle"
        className={`focus-ring flex h-8 items-center gap-1 rounded-full px-2.5 text-xs font-semibold transition ${
          props.drawOn ? "bg-ink text-paper-light" : "text-ink/70 hover:text-ink"
        }`}
      >
        {props.drawOn ? <PenLine className="size-4" /> : <PenOff className="size-4" />}
        {props.drawOn ? "Draw" : "Drawing off"}
      </button>
      {props.drawOn && (
        <div role="radiogroup" aria-label="Ink color" className="flex items-center">
          {INKS.map((i) => (
            <button
              key={i.id}
              role="radio"
              aria-checked={props.ink === i.id}
              aria-label={i.name}
              title={i.name}
              onClick={() => props.onInk(i.id)}
              className="focus-ring grid size-8 place-items-center rounded-full"
            >
              <span className={`block rounded-full border-2 border-ink transition-all ${props.ink === i.id ? "size-6" : "size-4"}`} style={{ background: i.color }} />
            </button>
          ))}
        </div>
      )}
    </div>
  );
  const cameraButton = (cls: string) => (
    <IconButton label={props.cameraOn ? "Turn camera off" : "Turn camera on"} onClick={props.onToggleCamera} className={cls}>
      {props.cameraOn ? <Camera className="size-5" /> : <CameraOff className="size-5" />}
    </IconButton>
  );

  return (
    <div className="flex w-full flex-col items-center gap-3">
    {/* Phones and tablets: drawing switch + ink colours get their own row */}
    {swatches("flex lg:hidden")}
    <div className="grid w-full grid-cols-[1fr_auto_1fr] items-center gap-2 sm:gap-4">
      {/* Ink */}
      <div className="flex min-w-0 items-center justify-end gap-1.5 sm:gap-2">
        {swatches("hidden lg:flex")}
        {cameraButton("sm:!hidden")}
        <IconButton label="Undo my last stroke" onClick={props.onUndo} disabled={!props.canUndo}>
          <Undo2 className="size-5" />
        </IconButton>
        <IconButton label="Clear the drawing" onClick={props.onClear} disabled={!props.canClear}>
          <Trash2 className="size-5" />
        </IconButton>
      </div>

      {/* Shutter */}
      <div className="flex flex-col items-center gap-1">
        {props.running ? (
          <button
            onClick={props.onCancel}
            aria-label="Stop the photo session"
            className="focus-ring grid size-[4.5rem] place-items-center rounded-full border-[3px] border-ink bg-paper-light text-ink shadow-[3px_3px_0_var(--color-ink)] sm:size-20"
          >
            <X className="size-7" />
          </button>
        ) : (
          <button
            onClick={props.onShoot}
            disabled={!props.canShoot}
            aria-label="Take a photo strip"
            data-testid="shutter"
            className="focus-ring group grid size-[4.5rem] place-items-center rounded-full border-[3px] border-ink bg-paper-light shadow-[3px_3px_0_var(--color-ink)] transition hover:-translate-y-0.5 disabled:opacity-45 sm:size-20"
          >
            <span className="block size-12 rounded-full border-2 border-ink bg-berry transition group-hover:scale-105 group-active:scale-90 sm:size-14" />
          </button>
        )}
      </div>

      {/* Timer + camera */}
      <div className="flex min-w-0 items-center gap-1.5 sm:gap-2">
        <div className="flex flex-col items-center">
          <span className="mb-0.5 hidden text-[10px] font-semibold uppercase tracking-[0.18em] text-ink/60 sm:block">Timer</span>
          <div role="radiogroup" aria-label="Timer" className="paper-soft flex rounded-full p-0.5">
            {TIMERS.map((t) => (
              <button
                key={t}
                role="radio"
                aria-checked={props.timer === t}
                onClick={() => props.onTimer(t)}
                className={`focus-ring rounded-full px-2 py-1 text-xs font-semibold transition sm:px-2.5 ${
                  props.timer === t ? "bg-berry text-paper-light" : "text-ink/70 hover:text-ink"
                }`}
              >
                {t === 0 ? "Off" : `${t}s`}
              </button>
            ))}
          </div>
        </div>
        <IconButton label={props.mirror ? "Mirror on" : "Mirror off"} onClick={props.onMirror} active={props.mirror} className="hidden sm:grid">
          <FlipHorizontal2 className="size-5" />
        </IconButton>
        {cameraButton("!hidden sm:!grid")}
      </div>
    </div>
    </div>
  );
}
