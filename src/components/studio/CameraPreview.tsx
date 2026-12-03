import { HandLandmarker } from "@mediapipe/tasks-vision";
import { VideoOff } from "lucide-react";
import { useEffect, useRef, type RefObject } from "react";
import type { HandFrame } from "../../lib/vision/types";

const CONNECTIONS = HandLandmarker.HAND_CONNECTIONS;

/**
 * Small live webcam preview with the 21 detected landmarks drawn on top.
 * The <video> element always stays mounted: tracking reads frames from it even when the preview is hidden.
 */
export function CameraPreview({
  videoRef,
  frameRef,
  active,
  mirror,
  showSkeleton,
  visible,
}: {
  videoRef: RefObject<HTMLVideoElement | null>;
  frameRef: RefObject<HandFrame>;
  active: boolean;
  mirror: boolean;
  showSkeleton: boolean;
  visible: boolean;
}) {
  const overlayRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = overlayRef.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx || !showSkeleton) {
      ctx?.clearRect(0, 0, canvas?.width ?? 0, canvas?.height ?? 0);
      return;
    }
    let raf = 0;
    const draw = () => {
      raf = requestAnimationFrame(draw);
      const w = canvas.clientWidth;
      const h = canvas.clientHeight;
      if (canvas.width !== w * 2 || canvas.height !== h * 2) {
        canvas.width = w * 2;
        canvas.height = h * 2;
      }
      ctx.setTransform(2, 0, 0, 2, 0, 0);
      ctx.clearRect(0, 0, w, h);
      const lm = frameRef.current.landmarks;
      if (!lm) return;
      // The video uses object-cover; mirror the same crop so dots sit on the fingers.
      const video = videoRef.current;
      const vw = video?.videoWidth || w;
      const vh = video?.videoHeight || h;
      const scale = Math.max(w / vw, h / vh);
      const ox = (w - vw * scale) / 2;
      const oy = (h - vh * scale) / 2;
      const px = (x: number) => ox + x * vw * scale;
      const py = (y: number) => oy + y * vh * scale;

      ctx.strokeStyle = "rgba(161, 212, 228, 0.85)";
      ctx.lineWidth = 1.5;
      for (const { start, end } of CONNECTIONS) {
        ctx.beginPath();
        ctx.moveTo(px(lm[start].x), py(lm[start].y));
        ctx.lineTo(px(lm[end].x), py(lm[end].y));
        ctx.stroke();
      }
      lm.forEach((p, i) => {
        ctx.fillStyle = i === 8 ? "#DDBB79" : "#F5EBD8";
        ctx.beginPath();
        ctx.arc(px(p.x), py(p.y), i === 8 ? 4 : 2.2, 0, Math.PI * 2);
        ctx.fill();
      });
    };
    raf = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(raf);
  }, [frameRef, showSkeleton, videoRef]);

  const flip = mirror ? "-scale-x-100" : "";

  return (
    <figure
      className={`glass relative aspect-[4/3] w-32 overflow-hidden rounded-2xl transition-opacity duration-300 sm:w-52 ${
        visible ? "opacity-100" : "pointer-events-none opacity-0"
      }`}
      aria-hidden={!visible}
    >
      <video ref={videoRef} data-testid="camera-video" playsInline muted className={`absolute inset-0 h-full w-full object-cover ${flip}`} />
      <canvas ref={overlayRef} className={`absolute inset-0 h-full w-full ${flip}`} />
      {!active && (
        <div className="absolute inset-0 grid place-items-center bg-forest-deep/80 text-ivory/50">
          <VideoOff className="size-6" />
        </div>
      )}
      <figcaption className="absolute bottom-1.5 left-2 flex items-center gap-1.5 text-[10px] font-medium text-ivory/80">
        <span className={`size-1.5 rounded-full ${active ? "bg-berry shadow-[0_0_6px_#A13942]" : "bg-ivory/40"}`} />
        {active ? "Live · on this device" : "Camera off"}
      </figcaption>
    </figure>
  );
}
