import { CheckSquare, CloudCheck, CloudUpload, RotateCcw, Square } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { useAuth } from "../../hooks/useAuth";
import { listAlbums, recentPhotos, type AlbumSummary, type Photo } from "../../lib/album/albumStore";
import { importDevicePhotos, type BackupResult } from "../../lib/cloud/backup";
import { cloudHashes } from "../../lib/cloud/cloudStore";
import { markOffered, offeredHashes, onImportRequest } from "../../lib/cloud/importOffer";
import { Dialog } from "../studio/Dialog";
import { PrimaryButton, SecondaryButton } from "../ui/Buttons";

interface Candidates {
  albums: Map<string, AlbumSummary>;
  /** Device photos that aren't in the account yet, newest first. */
  photos: Photo[];
}

type Phase = { kind: "choose" } | { kind: "running"; done: number; total: number } | { kind: "done"; result: BackupResult };

const n = (count: number) => `${count} ${count === 1 ? "photo" : "photos"}`;

async function loadCandidates(): Promise<Candidates> {
  const [albums, photos, inCloud] = await Promise.all([listAlbums(), recentPhotos(Number.MAX_SAFE_INTEGER), cloudHashes()]);
  return { albums: new Map(albums.map((a) => [a.id, a])), photos: photos.filter((p) => !inCloud.has(p.contentHash)) };
}

/**
 * After signing in: "Your Christmas memories are waiting!" Offers to copy the photos saved on this
 * device into the account. Opens by itself only when there are photos it hasn't offered before
 * (per account, per device), or from a "Move photos from this device" button. Nothing uploads until
 * "Import" is pressed; device copies are always kept; photos already in the account aren't listed.
 */
export function ImportPrompt({ autoOpen, onOpenAccount }: { autoOpen: boolean; onOpenAccount: () => void }) {
  const auth = useAuth();
  const userId = auth.status === "signed-in" ? (auth.user?.id ?? null) : null;
  const [open, setOpen] = useState(false);
  const [data, setData] = useState<Candidates | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [phase, setPhase] = useState<Phase>({ kind: "choose" });

  const show = useCallback((c: Candidates) => {
    setData(c);
    setSelected(new Set(c.photos.map((p) => p.id)));
    setPhase({ kind: "choose" });
    setLoadError(null);
    setOpen(true);
  }, []);

  // Signed in (or switched account): offer new device photos once.
  useEffect(() => {
    if (!userId || !autoOpen) return;
    let alive = true;
    loadCandidates().then(
      (c) => {
        if (!alive) return;
        const seen = offeredHashes(userId);
        if (!c.photos.some((p) => !seen.has(p.contentHash))) return;
        markOffered(userId, c.photos.map((p) => p.contentHash));
        show(c);
      },
      () => {}, // backups not set up or offline: don't interrupt; the buttons still explain
    );
    return () => {
      alive = false;
    };
  }, [userId, autoOpen, show]);

  // "Move photos from this device" buttons.
  useEffect(() => {
    if (!userId) return;
    return onImportRequest(() => {
      loadCandidates().then(
        (c) => {
          markOffered(userId, c.photos.map((p) => p.contentHash));
          show(c);
        },
        (err: unknown) => {
          setData(null);
          setLoadError(err instanceof Error ? err.message : String(err));
          setOpen(true);
        },
      );
    });
  }, [userId, show]);

  if (!userId) return null;

  const photos = data?.photos ?? [];
  const chosen = photos.filter((p) => selected.has(p.id));
  const running = phase.kind === "running";

  const start = async (list: Photo[]) => {
    if (!data) return;
    const byAlbum = new Map<string, Photo[]>();
    for (const p of list) byAlbum.set(p.albumId, [...(byAlbum.get(p.albumId) ?? []), p]);
    const groups = [...byAlbum].map(([albumId, ps]) => ({ album: data.albums.get(albumId) ?? { name: "My Christmas Memories", isDefault: true }, photos: ps }));
    setPhase({ kind: "running", done: 0, total: list.length });
    const result = await importDevicePhotos(groups, (done, total) => setPhase({ kind: "running", done, total }));
    // What's left (failed ones stay selected for "Try again").
    const fresh = await loadCandidates().catch(() => data);
    setData(fresh);
    const failed = new Set(result.failed.map((f) => f.photoId));
    setSelected(new Set(fresh.photos.filter((p) => failed.has(p.id)).map((p) => p.id)));
    setPhase({ kind: "done", result });
  };

  const toggle = (id: string) =>
    setSelected((s) => {
      const next = new Set(s);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  const close = () => !running && setOpen(false);
  const result = phase.kind === "done" ? phase.result : null;

  return (
    <Dialog open={open} onClose={close} title="Your Christmas memories are waiting!" testId="import-prompt" wide>
      {loadError ? (
        <p role="alert" className="mt-3 text-berry">
          {loadError}
        </p>
      ) : (
        <>
          {photos.length > 0 && !result && (
            <p className="mt-2 text-ink/75">
              Would you like to move your locally saved photos to your new account? {n(photos.length)} on this device{" "}
              {photos.length === 1 ? "isn't" : "aren't"} in your account yet. They'll stay on this device too.
            </p>
          )}

          {result && (
            <div role={result.failed.length ? "alert" : "status"} data-testid="import-result" className="mt-3 text-sm">
              {result.uploaded + result.already > 0 && (
                <p className="flex items-center gap-2 font-semibold text-ink">
                  <CloudCheck className="size-4 shrink-0 text-frost-deep" />
                  {result.uploaded > 0 ? `Imported ${n(result.uploaded)}` : ""}
                  {result.uploaded > 0 && result.already > 0 ? ", " : ""}
                  {result.already > 0 ? `${n(result.already)} already in your account` : ""}. The copies on this device are kept.
                </p>
              )}
              {result.failed.length > 0 && (
                <p className="mt-1 font-medium text-berry">
                  {n(result.failed.length)} didn't import: {result.failed[0].message}
                </p>
              )}
            </div>
          )}

          {photos.length === 0 ? (
            <div className="mt-4" data-testid="import-nothing">
              <p className="flex items-center gap-2 text-ink/75">
                <CloudCheck className="size-5 shrink-0 text-frost-deep" /> Every photo on this device is in your account.
              </p>
              <div className="mt-5 flex flex-wrap gap-3">
                <PrimaryButton
                  onClick={() => {
                    setOpen(false);
                    onOpenAccount();
                  }}
                >
                  Open my account albums
                </PrimaryButton>
                <SecondaryButton onClick={close}>Done</SecondaryButton>
              </div>
            </div>
          ) : (
            <>
              <div className="mt-4 flex flex-wrap items-center justify-between gap-2 text-sm">
                <span className="font-semibold text-ink" data-testid="import-count">
                  {chosen.length} of {n(photos.length)} selected
                </span>
                <span className="flex gap-3">
                  <button disabled={running} onClick={() => setSelected(new Set(photos.map((p) => p.id)))} className="focus-ring rounded-full font-semibold text-berry hover:underline">
                    Select all
                  </button>
                  <button disabled={running} onClick={() => setSelected(new Set())} className="focus-ring rounded-full font-semibold text-berry hover:underline">
                    Select none
                  </button>
                </span>
              </div>

              <ul className="mt-3 grid max-h-[42dvh] grid-cols-3 gap-3 overflow-y-auto p-1 sm:grid-cols-5" aria-label="Photos on this device">
                {photos.map((p) => {
                  const on = selected.has(p.id);
                  const album = data?.albums.get(p.albumId)?.name ?? "";
                  return (
                    <li key={p.id}>
                      <label className={`focus-within:ring-2 focus-within:ring-berry block cursor-pointer rounded-xl p-1.5 transition ${on ? "bg-mint/25" : "opacity-60"}`}>
                        <input type="checkbox" className="sr-only" checked={on} disabled={running} onChange={() => toggle(p.id)} aria-label={`${p.caption || "Photo strip"} in ${album}`} />
                        <span className="relative block">
                          <img src={p.thumb} alt="" className="mx-auto h-28 w-auto border-2 border-ink bg-paper-light object-contain" />
                          <span aria-hidden className="absolute right-0 top-0 rounded-md bg-paper-light">
                            {on ? <CheckSquare className="size-5 text-berry" /> : <Square className="size-5 text-ink/70" />}
                          </span>
                        </span>
                        <span className="mt-1 block truncate text-center text-xs text-ink/70">{album}</span>
                      </label>
                    </li>
                  );
                })}
              </ul>

              {phase.kind === "running" && (
                <div role="status" className="mt-4">
                  <p className="text-sm font-semibold text-ink">
                    Importing {Math.min(phase.done + 1, phase.total)} of {phase.total}…
                  </p>
                  <progress className="mt-2 h-2 w-full" max={phase.total} value={phase.done} aria-label="Import progress" />
                  <p className="mt-1 text-xs text-ink/70">Keep this page open until it's done.</p>
                </div>
              )}

              <div className="mt-5 flex flex-wrap gap-3">
                <PrimaryButton onClick={() => start(chosen)} disabled={running || chosen.length === 0}>
                  {result?.failed.length ? <RotateCcw className="size-5" /> : <CloudUpload className="size-5" />}
                  {result?.failed.length ? "Try again" : `Import ${n(chosen.length)}`}
                </PrimaryButton>
                <SecondaryButton onClick={close} disabled={running}>
                  {result ? "Done" : "Not now"}
                </SecondaryButton>
              </div>
              <p className="mt-3 text-xs text-ink/70">
                Each photo goes into the album with the same name in your private account. Nothing is deleted from this device.
              </p>
            </>
          )}
        </>
      )}
    </Dialog>
  );
}
