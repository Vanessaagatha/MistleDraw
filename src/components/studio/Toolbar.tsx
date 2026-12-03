import { Aperture, Camera, CameraOff, Trash2, Undo2 } from "lucide-react";
import { INKS, type InkId } from "../../config/palette";
import { IconButton } from "../ui/Buttons";

const Divider = () => <span aria-hidden className="mx-0.5 h-7 w-px shrink-0 bg-ivory/15 sm:mx-1" />;

export function Toolbar({
  ink,
  onInk,
  size,
  onSize,
  canUndo,
  onUndo,
  canClear,
  onClear,
  onSnapshot,
  cameraOn,
  onToggleCamera,
}: {
  ink: InkId;
  onInk: (id: InkId) => void;
  size: number;
  onSize: (n: number) => void;
  canUndo: boolean;
  onUndo: () => void;
  canClear: boolean;
  onClear: () => void;
  onSnapshot: () => void;
  cameraOn: boolean;
  onToggleCamera: () => void;
}) {
  const color = INKS.find((i) => i.id === ink)?.color ?? "#DDBB79";
  return (
    <div role="toolbar" aria-label="Drawing tools" className="glass flex max-w-full items-center gap-0.5 overflow-x-auto rounded-full p-1.5 sm:gap-1 sm:px-2.5">
      <div role="radiogroup" aria-label="Ink color" className="flex items-center">
        {INKS.map((i) => (
          <button
            key={i.id}
            role="radio"
            aria-checked={ink === i.id}
            aria-label={i.name}
            title={i.name}
            onClick={() => onInk(i.id)}
            className="focus-ring grid size-9 shrink-0 place-items-center rounded-full transition hover:scale-110"
          >
            <span
              className={`block rounded-full transition-all ${ink === i.id ? "size-6 ring-2 ring-ivory/90 ring-offset-2 ring-offset-forest-deep" : "size-[1.15rem]"}`}
              style={{ background: i.color, boxShadow: ink === i.id ? `0 0 16px ${i.color}` : undefined }}
            />
          </button>
        ))}
      </div>

      <Divider />

      <label className="hidden items-center gap-2 px-1 md:flex" title="Brush size">
        <span className="sr-only">Brush size</span>
        <span className="grid size-7 place-items-center">
          <span className="rounded-full" style={{ width: Math.max(4, size / 2), height: Math.max(4, size / 2), background: color, boxShadow: `0 0 10px ${color}` }} />
        </span>
        <input type="range" min={6} max={44} step={2} value={size} onChange={(e) => onSize(Number(e.target.value))} className="w-24 accent-[#DDBB79]" />
      </label>

      <Divider />

      <IconButton label="Undo my last stroke" onClick={onUndo} disabled={!canUndo}>
        <Undo2 className="size-5" />
      </IconButton>
      <IconButton label="Clear the canvas" onClick={onClear} disabled={!canClear}>
        <Trash2 className="size-5" />
      </IconButton>

      <Divider />

      <IconButton label="Take a photo" onClick={onSnapshot} className="!text-gold hover:!bg-gold/15">
        <Aperture className="size-5" />
      </IconButton>
      <IconButton label={cameraOn ? "Turn camera off" : "Turn camera on"} onClick={onToggleCamera} active={cameraOn}>
        {cameraOn ? <Camera className="size-5" /> : <CameraOff className="size-5" />}
      </IconButton>
    </div>
  );
}
