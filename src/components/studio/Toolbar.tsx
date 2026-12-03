import { Camera, CameraOff, Eye, EyeOff } from "lucide-react";
import { INKS, type InkId } from "../../config/palette";
import { IconButton } from "../ui/Buttons";

/** Floating studio toolbar. Ink and size already drive the live cursor; Phase 2 uses them for strokes. */
export function Toolbar({
  ink,
  onInk,
  size,
  onSize,
  cameraOn,
  onToggleCamera,
  previewVisible,
  onTogglePreview,
}: {
  ink: InkId;
  onInk: (id: InkId) => void;
  size: number;
  onSize: (n: number) => void;
  cameraOn: boolean;
  onToggleCamera: () => void;
  previewVisible: boolean;
  onTogglePreview: () => void;
}) {
  const color = INKS.find((i) => i.id === ink)?.color ?? "#DDBB79";
  return (
    <div role="toolbar" aria-label="Drawing tools" className="glass flex items-center gap-1 rounded-full p-1.5 sm:gap-2 sm:px-3">
      <div role="radiogroup" aria-label="Ink color" className="flex items-center gap-1 sm:gap-1.5">
        {INKS.map((i) => (
          <button
            key={i.id}
            role="radio"
            aria-checked={ink === i.id}
            aria-label={i.name}
            title={i.name}
            onClick={() => onInk(i.id)}
            className="focus-ring grid size-9 place-items-center rounded-full transition hover:scale-110"
          >
            <span
              className={`block rounded-full transition-all ${ink === i.id ? "size-6 ring-2 ring-ivory/90 ring-offset-2 ring-offset-forest-deep" : "size-5"}`}
              style={{ background: i.color, boxShadow: ink === i.id ? `0 0 14px ${i.color}` : undefined }}
            />
          </button>
        ))}
      </div>

      <span aria-hidden className="mx-1 h-7 w-px bg-ivory/15" />

      <label className="hidden items-center gap-2.5 px-1 sm:flex" title="Brush size">
        <span className="sr-only">Brush size</span>
        <span className="grid size-7 place-items-center">
          <span className="rounded-full" style={{ width: Math.max(4, size / 2), height: Math.max(4, size / 2), background: color }} />
        </span>
        <input
          type="range"
          min={8}
          max={48}
          step={2}
          value={size}
          onChange={(e) => onSize(Number(e.target.value))}
          className="w-24 accent-[#DDBB79]"
        />
      </label>

      <span aria-hidden className="mx-1 hidden h-7 w-px bg-ivory/15 sm:block" />

      <IconButton label={cameraOn ? "Turn camera off" : "Turn camera on"} onClick={onToggleCamera} active={cameraOn}>
        {cameraOn ? <Camera className="size-5" /> : <CameraOff className="size-5" />}
      </IconButton>
      <IconButton label={previewVisible ? "Hide camera preview" : "Show camera preview"} onClick={onTogglePreview}>
        {previewVisible ? <Eye className="size-5" /> : <EyeOff className="size-5" />}
      </IconButton>
    </div>
  );
}
