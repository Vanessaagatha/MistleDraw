import { useCallback, useEffect, useRef, useState, type RefObject } from "react";

export type CameraStatus =
  | "idle"
  | "requesting"
  | "active"
  | "denied"
  | "notfound"
  | "inuse"
  | "insecure"
  | "unsupported"
  | "ended"
  | "error";

export interface CameraState {
  status: CameraStatus;
  errorDetail: string | null;
  devices: MediaDeviceInfo[];
  deviceId: string | null;
}

function classify(err: unknown): { status: CameraStatus; detail: string } {
  const e = err as DOMException;
  const detail = e?.message || String(err);
  switch (e?.name) {
    case "NotAllowedError":
    case "PermissionDeniedError":
    case "SecurityError":
      return { status: "denied", detail };
    case "NotFoundError":
    case "DevicesNotFoundError":
    case "OverconstrainedError":
      return { status: "notfound", detail };
    case "NotReadableError":
    case "TrackStartError":
    case "AbortError":
      return { status: "inuse", detail };
    default:
      return { status: "error", detail };
  }
}

async function cameraPermission(): Promise<PermissionState | null> {
  try {
    return (await navigator.permissions?.query({ name: "camera" as PermissionName }))?.state ?? null;
  } catch {
    return null; // some browsers can't query "camera"
  }
}

/** Has the user already granted camera access? (Lets us skip the permission primer.) */
export async function cameraAlreadyGranted(): Promise<boolean> {
  return (await cameraPermission()) === "granted";
}

/**
 * Owns the webcam stream: request, attach to <video>, switch devices, and ALWAYS
 * stop every track when stopped or when the component using it unmounts.
 */
export function useCamera(videoRef: RefObject<HTMLVideoElement | null>) {
  const [state, setState] = useState<CameraState>({ status: "idle", errorDetail: null, devices: [], deviceId: null });
  const streamRef = useRef<MediaStream | null>(null);
  const requestId = useRef(0);

  const releaseStream = useCallback(() => {
    streamRef.current?.getTracks().forEach((t) => {
      t.onended = null;
      t.stop();
    });
    streamRef.current = null;
    const video = videoRef.current;
    if (video) {
      video.pause();
      video.srcObject = null;
    }
  }, [videoRef]);

  const stop = useCallback(() => {
    requestId.current++; // cancels any request still in flight
    releaseStream();
    setState((s) => ({ ...s, status: "idle", errorDetail: null }));
  }, [releaseStream]);

  const start = useCallback(
    async (deviceId?: string | null) => {
      if (!window.isSecureContext) {
        setState((s) => ({ ...s, status: "insecure", errorDetail: null }));
        return;
      }
      if (!navigator.mediaDevices?.getUserMedia) {
        setState((s) => ({ ...s, status: "unsupported", errorDetail: null }));
        return;
      }
      const id = ++requestId.current;
      releaseStream();
      setState((s) => ({ ...s, status: "requesting", errorDetail: null }));

      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          audio: false,
          video: {
            ...(deviceId ? { deviceId: { exact: deviceId } } : { facingMode: "user" }),
            width: { ideal: 1280 },
            height: { ideal: 720 },
            frameRate: { ideal: 30 },
          },
        });
        if (id !== requestId.current) {
          // The user left or asked again while we waited: never leave a camera running.
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        streamRef.current = stream;
        const track = stream.getVideoTracks()[0];
        track.onended = () => {
          if (streamRef.current === stream) {
            releaseStream();
            setState((s) => ({ ...s, status: "ended", errorDetail: null }));
          }
        };

        const video = videoRef.current;
        if (video) {
          video.srcObject = stream;
          video.muted = true;
          video.playsInline = true;
          await video.play().catch(() => {
            /* autoplay of a muted inline video is allowed; ignore spurious interruptions */
          });
        }

        const devices = (await navigator.mediaDevices.enumerateDevices()).filter((d) => d.kind === "videoinput");
        if (id !== requestId.current) return;
        setState({
          status: "active",
          errorDetail: null,
          devices,
          deviceId: track.getSettings().deviceId ?? deviceId ?? null,
        });
      } catch (err) {
        if (id !== requestId.current) return;
        let { status, detail } = classify(err);
        // Browsers disagree on the error name for a blocked camera; the permission state is reliable.
        if (status !== "denied" && (await cameraPermission()) === "denied") status = "denied";
        if (id !== requestId.current) return;
        setState((s) => ({ ...s, status, errorDetail: detail }));
      }
    },
    [releaseStream, videoRef],
  );

  // Leaving the studio (unmount) or closing the tab always turns the camera off.
  useEffect(() => {
    const requests = requestId;
    const onUnload = () => releaseStream();
    window.addEventListener("pagehide", onUnload);
    return () => {
      window.removeEventListener("pagehide", onUnload);
      requests.current++; // cancel a permission prompt that is still open
      releaseStream();
    };
  }, [releaseStream]);

  return { ...state, start, stop };
}
