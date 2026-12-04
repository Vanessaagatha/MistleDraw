import { Download, Star, Trash2 } from "lucide-react";
import { useEffect, useState } from "react";
import type { AlbumSummary, Photo } from "../../hooks/useAlbums";
import { deletePhoto, getPhotoBlob, MAX_CAPTION, movePhoto, setCaption, setCover } from "../../lib/album/albumStore";
import { downloadBlob } from "../../lib/booth/scene";
import { Dialog } from "../studio/Dialog";
import { PrimaryButton, SecondaryButton } from "../ui/Buttons";

const slug = (s: string) =>
  s
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 40) || "album";

function stamp(t: number) {
  const d = new Date(t);
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}${p(d.getHours())}${p(d.getMinutes())}`;
}

/** One photo, full size: caption, cover, move, download, delete. */
export function PhotoViewer({ photo, album, albums, onClose }: { photo: Photo | null; album: AlbumSummary; albums: AlbumSummary[]; onClose: () => void }) {
  const [url, setUrl] = useState<string | null>(null);
  const [blob, setBlob] = useState<Blob | null>(null);
  const [caption, setCaptionText] = useState(photo?.caption ?? "");
  const [note, setNote] = useState<{ tone: "good" | "bad"; text: string } | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);

  // Mounted once per photo (keyed by id in AlbumDetail): load the full-size image.
  const photoId = photo?.id;
  useEffect(() => {
    if (!photoId) return;
    let alive = true;
    let objectUrl: string | null = null;
    getPhotoBlob(photoId).then((b) => {
      if (!alive || !b) return;
      objectUrl = URL.createObjectURL(b);
      setBlob(b);
      setUrl(objectUrl);
    });
    return () => {
      alive = false;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [photoId]);

  const run = async (work: () => Promise<void>, ok: string) => {
    try {
      await work();
      setNote({ tone: "good", text: ok });
    } catch (err) {
      setNote({ tone: "bad", text: err instanceof Error ? err.message : String(err) });
    }
  };

  const others = albums.filter((a) => a.id !== album.id);
  const isCover = !!photo && album.coverPhotoId === photo.id;

  return (
    <Dialog open={!!photo} onClose={onClose} title={photo?.caption || "Photo strip"} testId="photo-viewer" wide>
      {photo && (
        <div className="mt-4 grid gap-5 sm:grid-cols-[minmax(0,180px)_1fr]">
          <div className="mx-auto w-full max-w-[180px]">
            {url ? (
              <img src={url} alt={photo.caption || "Photo strip"} className="w-full border-2 border-ink shadow-[3px_3px_0_var(--color-ink)]" data-testid="viewer-image" />
            ) : (
              <img src={photo.thumb} alt="" className="w-full border-2 border-ink opacity-70" />
            )}
          </div>

          <div className="flex min-w-0 flex-col gap-3">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void run(() => setCaption(photo.id, caption), "Caption saved.");
              }}
            >
              <label className="text-sm font-medium text-ink/75">
                Caption
                <textarea
                  value={caption}
                  maxLength={MAX_CAPTION}
                  rows={2}
                  onChange={(e) => setCaptionText(e.target.value)}
                  placeholder="Who, where, what happened…"
                  className="hand focus-ring mt-1 block w-full resize-none rounded-2xl border-2 border-ink/60 bg-paper-light px-3 py-2 text-xl leading-tight text-ink"
                />
              </label>
              <SecondaryButton type="submit" disabled={caption.trim() === photo.caption} className="mt-2 !px-4 !py-1.5 text-sm">
                Save caption
              </SecondaryButton>
            </form>

            <div className="flex flex-wrap gap-2">
              <SecondaryButton onClick={() => run(() => setCover(album.id, photo.id), "Now the album cover.")} disabled={isCover} className="!px-4 !py-2 text-sm">
                <Star className="size-4" /> {isCover ? "Album cover" : "Set as cover"}
              </SecondaryButton>
              <SecondaryButton
                onClick={() => blob && downloadBlob(blob, `mistledraw-${slug(album.name)}-${stamp(photo.createdAt)}.jpg`)}
                disabled={!blob}
                className="!px-4 !py-2 text-sm"
              >
                <Download className="size-4" /> Download
              </SecondaryButton>
            </div>

            {others.length > 0 && (
              <label className="flex items-center gap-2 text-sm text-ink/75">
                Move to
                <select
                  aria-label="Move to album"
                  value=""
                  onChange={(e) => {
                    const target = others.find((a) => a.id === e.target.value);
                    if (target) void run(() => movePhoto(photo.id, target.id).then(onClose), `Moved to “${target.name}”.`);
                  }}
                  className="focus-ring min-w-0 flex-1 rounded-full border-2 border-ink/60 bg-paper-light px-3 py-1.5 text-sm font-medium text-ink"
                >
                  <option value="" disabled>
                    Choose an album…
                  </option>
                  {others.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.name}
                    </option>
                  ))}
                </select>
              </label>
            )}

            {confirmDelete ? (
              <div className="rounded-2xl border-2 border-berry/50 bg-berry/5 p-3" role="alertdialog" aria-label="Delete this photo?">
                <p className="text-sm text-ink">Delete this photo from this device? This can't be undone.</p>
                <div className="mt-2 flex gap-2">
                  <SecondaryButton onClick={() => setConfirmDelete(false)} className="!px-4 !py-1.5 text-sm">
                    Keep
                  </SecondaryButton>
                  <PrimaryButton onClick={() => run(() => deletePhoto(photo.id).then(onClose), "Deleted.")} className="!px-4 !py-1.5 text-sm">
                    Delete photo
                  </PrimaryButton>
                </div>
              </div>
            ) : (
              <button
                onClick={() => setConfirmDelete(true)}
                className="focus-ring flex w-fit items-center gap-1.5 rounded-full px-1 text-sm font-semibold text-berry hover:underline"
              >
                <Trash2 className="size-4" /> Delete photo
              </button>
            )}

            {note && (
              <p role={note.tone === "bad" ? "alert" : "status"} className={`text-sm font-medium ${note.tone === "bad" ? "text-berry" : "text-leaf"}`}>
                {note.text}
              </p>
            )}
            <p className="text-xs text-ink/50">
              {photo.shots} frames · {new Date(photo.createdAt).toLocaleString()}
            </p>
          </div>
        </div>
      )}
    </Dialog>
  );
}
