import { Cloud, CloudCheck, RotateCcw } from "lucide-react";
import { useState } from "react";
import type { AlbumSummary, Photo } from "../../hooks/useAlbums";
import { backupDevicePhotos, type BackupResult } from "../../lib/cloud/backup";
import { PrimaryButton, SecondaryButton } from "../ui/Buttons";

type State = { kind: "idle" } | { kind: "running"; done: number; total: number } | { kind: "done"; result: BackupResult };

const n = (count: number) => `${count} ${count === 1 ? "photo" : "photos"}`;

/**
 * "Back up to my account" for a device album. Uploads only on this press, one photo at a time,
 * with progress; failures can be retried; the copies on this device are never touched.
 */
export function BackupPanel({
  album,
  photos,
  backedUp,
  onOpenCloud,
}: {
  album: AlbumSummary;
  photos: Photo[];
  backedUp: Set<string>;
  onOpenCloud: (cloudAlbumId: string | null) => void;
}) {
  const [state, setState] = useState<State>({ kind: "idle" });
  const pending = photos.filter((p) => !backedUp.has(p.contentHash));

  const run = async (list: Photo[]) => {
    setState({ kind: "running", done: 0, total: list.length });
    const result = await backupDevicePhotos(album, list, (done, total) => setState({ kind: "running", done, total }));
    setState({ kind: "done", result });
  };

  return (
    <section className="paper-soft mt-6 rounded-3xl px-4 py-3.5" aria-label="Back up" data-testid="backup-panel">
      {state.kind === "running" ? (
        <div role="status">
          <p className="flex items-center gap-2 text-sm font-semibold text-ink">
            <Cloud className="size-4 shrink-0 animate-pulse text-frost-deep" /> Backing up {Math.min(state.done + 1, state.total)} of {state.total}…
          </p>
          <progress className="mt-2 h-2 w-full accent-[var(--color-frost-deep)]" max={state.total} value={state.done} aria-label="Backup progress" />
          <p className="mt-1 text-xs text-ink/70">Keep this page open until it's done.</p>
        </div>
      ) : (
        <>
          {state.kind === "done" && (
            <div role={state.result.failed.length ? "alert" : "status"} data-testid="backup-result" className="mb-2 text-sm">
              {state.result.uploaded + state.result.already > 0 && (
                <p className="flex items-center gap-2 font-semibold text-ink">
                  <CloudCheck className="size-4 shrink-0 text-frost-deep" />
                  {state.result.uploaded > 0 ? `Backed up ${n(state.result.uploaded)}` : ""}
                  {state.result.uploaded > 0 && state.result.already > 0 ? ", " : ""}
                  {state.result.already > 0 ? `${n(state.result.already)} already in your account` : ""}.
                </p>
              )}
              {state.result.failed.length > 0 && (
                <p className="mt-1 font-medium text-berry">
                  {n(state.result.failed.length)} didn't back up: {state.result.failed[0].message}
                </p>
              )}
            </div>
          )}

          {pending.length === 0 ? (
            <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-ink/75" data-testid="all-backed-up">
              <CloudCheck className="size-4 shrink-0 text-frost-deep" /> Every photo here is backed up in your account.
              <button
                onClick={() => onOpenCloud(state.kind === "done" ? (state.result.cloudAlbum?.id ?? null) : null)}
                className="focus-ring rounded-full font-semibold text-berry underline-offset-4 hover:underline"
              >
                Open in my account
              </button>
            </p>
          ) : (
            <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
              {state.kind === "done" && state.result.failed.length > 0 ? (
                <PrimaryButton onClick={() => run(pending)} className="!px-4 !py-2 text-sm">
                  <RotateCcw className="size-4" /> Try again
                </PrimaryButton>
              ) : (
                <SecondaryButton onClick={() => run(pending)} className="!px-4 !py-2 text-sm">
                  <Cloud className="size-4" /> Back up to my account
                </SecondaryButton>
              )}
              <p className="min-w-0 flex-1 text-xs text-ink/70">
                {n(pending.length)} not backed up yet. Copies go to “{album.name}” in your private account (where you can also share it with a link); they stay on this device too.
              </p>
            </div>
          )}
        </>
      )}
    </section>
  );
}
