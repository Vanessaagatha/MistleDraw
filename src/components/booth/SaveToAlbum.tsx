import { BookmarkPlus, Check, CloudCheck, FolderPlus, Images, RotateCcw } from "lucide-react";
import { useState } from "react";
import type { PrintedStrip } from "../../hooks/useShootSession";
import { useAlbumList } from "../../hooks/useAlbums";
import { useAuth } from "../../hooks/useAuth";
import { AlbumError, createAlbum, MAX_NAME, savePhoto, type AlbumSummary, type Photo } from "../../lib/album/albumStore";
import { backupDevicePhotos } from "../../lib/cloud/backup";
import { markOffered } from "../../lib/cloud/importOffer";
import { PrimaryButton } from "../ui/Buttons";

type SaveState =
  | { kind: "idle" }
  | { kind: "saving" }
  | { kind: "saved"; album: AlbumSummary; photo: Photo; duplicate: boolean; backup: Backup | null }
  | { kind: "error"; message: string };

const NEW = "__new__";

/** "Save to album" on the print-out: one press saves the full strip on this device. Keyed per strip by PrintOut. */
export function SaveToAlbum({ strip, onOpenAlbum }: { strip: PrintedStrip | null; onOpenAlbum: (albumId: string) => void }) {
  const albums = useAlbumList();
  const list = albums.status === "ready" ? albums.data : [];
  const [albumId, setAlbumId] = useState<string>("");
  const [newName, setNewName] = useState("");
  const [state, setState] = useState<SaveState>({ kind: "idle" });
  const auth = useAuth();
  const signedIn = auth.status === "signed-in";
  const [alsoBackUp, setAlsoBackUp] = useState(false);

  const chosen = albumId && (albumId === NEW || list.some((a) => a.id === albumId)) ? albumId : (list[0]?.id ?? "");

  // Only on an explicit choice: the "Also back up" box, or "Try again".
  const backUp = async (album: AlbumSummary, photo: Photo) => {
    setState((s) => (s.kind === "saved" ? { ...s, backup: { kind: "running" } } : s));
    const r = await backupDevicePhotos(album, [photo]);
    const backup: Backup = r.failed.length ? { kind: "error", message: r.failed[0].message } : { kind: "done" };
    setState((s) => (s.kind === "saved" ? { ...s, backup } : s));
  };

  const save = async () => {
    if (!strip || !chosen) return;
    setState({ kind: "saving" });
    try {
      let target = list.find((a) => a.id === chosen) ?? null;
      if (chosen === NEW) {
        const created = await createAlbum(newName);
        setAlbumId(created.id);
        setNewName("");
        target = { ...created, count: 0, coverThumb: null };
      }
      if (!target) throw new AlbumError("Choose an album.");
      const { photo, duplicate } = await savePhoto({
        blob: strip.blob,
        thumb: strip.thumb,
        width: strip.width,
        height: strip.height,
        shots: strip.shots,
        style: strip.style,
        albumId: target.id,
      });
      const home = list.find((a) => a.id === photo.albumId) ?? target;
      // Saved while signed in: the person already chose about backup here, so the import prompt won't ask again.
      if (signedIn && auth.user) markOffered(auth.user.id, [photo.contentHash]);
      const backup = signedIn && alsoBackUp;
      setState({ kind: "saved", album: home, photo, duplicate, backup: backup ? { kind: "running" } : null });
      if (backup) await backUp(home, photo);
    } catch (err) {
      setState({ kind: "error", message: err instanceof Error ? err.message : "Couldn't save the strip." });
    }
  };

  if (albums.status === "error") {
    return (
      <p role="alert" className="rounded-2xl bg-berry/10 px-3 py-2 text-sm text-berry">
        Albums aren't available in this browser ({albums.error}). Use Download to keep your strip.
      </p>
    );
  }

  if (state.kind === "saved") {
    return (
      <div className="rounded-2xl border-2 border-mint bg-mint/15 px-3 py-2.5 text-left" data-testid="saved-note" role="status">
        <p className="flex items-center gap-2 text-sm font-semibold text-ink">
          <Check className="size-4 shrink-0" />
          {state.duplicate ? `Already in “${state.album.name}”` : `Saved in “${state.album.name}”`}
        </p>
        {state.backup && <BackupNote backup={state.backup} onRetry={() => backUp(state.album, state.photo)} />}
        <button onClick={() => onOpenAlbum(state.album.id)} className="focus-ring mt-1 flex items-center gap-1.5 rounded-full text-sm font-semibold text-berry underline-offset-4 hover:underline">
          <Images className="size-4" /> Open album
        </button>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-2">
      <PrimaryButton onClick={save} disabled={!strip || !chosen || state.kind === "saving" || (chosen === NEW && !newName.trim())} className="w-full">
        <BookmarkPlus className="size-5" /> {state.kind === "saving" ? "Saving…" : "Save to album"}
      </PrimaryButton>
      <label className="flex items-center gap-2 text-sm text-ink/75">
        <span className="shrink-0">in</span>
        <select
          aria-label="Album"
          value={chosen}
          onChange={(e) => setAlbumId(e.target.value)}
          className="focus-ring min-w-0 flex-1 rounded-full border-2 border-ink/60 bg-paper-light px-3 py-1.5 text-sm font-medium text-ink"
        >
          {list.map((a) => (
            <option key={a.id} value={a.id}>
              {a.name}
            </option>
          ))}
          <option value={NEW}>+ New album…</option>
        </select>
      </label>
      {chosen === NEW && (
        <label className="flex items-center gap-2">
          <FolderPlus className="size-4 shrink-0 text-ink/70" />
          <input
            autoFocus
            aria-label="New album name"
            placeholder="e.g. Family Christmas 2026"
            maxLength={MAX_NAME}
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && save()}
            className="focus-ring min-w-0 flex-1 rounded-full border-2 border-ink/60 bg-paper-light px-3 py-1.5 text-sm"
          />
        </label>
      )}
      {state.kind === "error" && (
        <p role="alert" className="text-sm font-medium text-berry">
          {state.message}
        </p>
      )}
      {signedIn ? (
        <label className="flex items-center gap-2 text-sm text-ink/75">
          <input type="checkbox" checked={alsoBackUp} onChange={(e) => setAlsoBackUp(e.target.checked)} className="size-4 accent-[var(--color-berry)]" />
          Also back up to my account
        </label>
      ) : (
        <p className="text-xs text-ink/70">Saved only on this device. Nothing is uploaded.</p>
      )}
    </div>
  );
}

type Backup = { kind: "running" } | { kind: "done" } | { kind: "error"; message: string };

function BackupNote({ backup, onRetry }: { backup: Backup; onRetry: () => void }) {
  if (backup.kind === "running") return <p className="mt-1 text-sm text-ink/70">Backing up to your account…</p>;
  if (backup.kind === "done")
    return (
      <p className="mt-1 flex items-center gap-2 text-sm font-semibold text-ink" data-testid="strip-backed-up">
        <CloudCheck className="size-4 shrink-0 text-frost-deep" /> Backed up to your account
      </p>
    );
  return (
    <p role="alert" className="mt-1 text-sm font-medium text-berry">
      {backup.message}{" "}
      <button onClick={onRetry} className="inline-flex items-center gap-1 font-semibold underline underline-offset-2">
        <RotateCcw className="size-3.5" /> Try again
      </button>
    </p>
  );
}
