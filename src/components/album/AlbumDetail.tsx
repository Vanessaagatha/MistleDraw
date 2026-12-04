import { ArrowLeft, Camera, CloudCheck, Pencil, Send, Trash2 } from "lucide-react";
import { ShareDialog } from "../share/ShareDialog";
import { useEffect, useState } from "react";
import { useAlbumList, useAlbumPhotos, useBackedUp, type Photo } from "../../hooks/useAlbums";
import { DEFAULT_ALBUM_NAME } from "../../lib/album/albumStore";
import type { AlbumSource } from "../../lib/album/source";
import type { OpenAlbum } from "./AlbumPage";
import { BackupPanel } from "./BackupPanel";
import { Dialog } from "../studio/Dialog";
import { PrimaryButton, SecondaryButton } from "../ui/Buttons";
import type { NavTarget } from "../ui/MainNav";
import { NameDialog } from "./NameDialog";
import { PhotoViewer } from "./PhotoViewer";

const TILTS = [-3, 2, -1.5, 3, -2, 1];

interface Props {
  albumId: string;
  source: AlbumSource;
  /** Signed-in account, if any: device albums can then be backed up to it. */
  userId: string | null;
  onBack: () => void;
  onOpenAlbum: OpenAlbum;
  onGo: (to: NavTarget) => void;
}

/** One album: its strips hang from a string of lights; click one to open it. */
export function AlbumDetail({ albumId, source, userId, onBack, onOpenAlbum, onGo }: Props) {
  const albums = useAlbumList(source);
  const photos = useAlbumPhotos(albumId, source);
  const onDevice = source.where === "device";
  const backedUp = useBackedUp(onDevice ? userId : null);
  const album = albums.status === "ready" ? (albums.data.find((a) => a.id === albumId) ?? null) : undefined;
  const list = photos.status === "ready" ? photos.data : [];

  const [renaming, setRenaming] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [sharing, setSharing] = useState(false);
  const [openId, setOpenId] = useState<string | null>(null);
  const open: Photo | null = list.find((p) => p.id === openId) ?? null;

  // The album was deleted (here or in another tab): back to the shelf.
  useEffect(() => {
    if (album === null) onBack();
  }, [album, onBack]);

  if (!album) return <p className="text-ink/70">{albums.status === "error" ? albums.error : "Opening the album…"}</p>;

  return (
    <>
      <button onClick={onBack} className="focus-ring -ml-1 flex items-center gap-1.5 rounded-full px-1 text-sm font-semibold text-ink/70 hover:text-berry">
        <ArrowLeft className="size-4" /> All albums
      </button>
      <div className="mt-3 flex flex-wrap items-end justify-between gap-3">
        <div className="min-w-0">
          <h1 className="break-words text-3xl font-semibold text-ink sm:text-4xl">{album.name}</h1>
          <p className="mt-1 text-sm text-ink/70">
            {album.count} {album.count === 1 ? "photo" : "photos"}
            {onDevice ? " · on this device" : " · in your account"}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {!onDevice && (
            <PrimaryButton onClick={() => setSharing(true)} className="!px-4 !py-2 text-sm">
              <Send className="size-4" /> Share
            </PrimaryButton>
          )}
          <SecondaryButton onClick={() => setRenaming(true)} className="!px-4 !py-2 text-sm">
            <Pencil className="size-4" /> Rename
          </SecondaryButton>
          {!album.isDefault && (
            <SecondaryButton onClick={() => setDeleting(true)} className="!px-4 !py-2 text-sm !text-berry">
              <Trash2 className="size-4" /> Delete album
            </SecondaryButton>
          )}
        </div>
      </div>

      {onDevice && userId && list.length > 0 && (
        <BackupPanel
          key={albumId}
          album={album}
          photos={list}
          backedUp={backedUp}
          onOpenCloud={(id) => onOpenAlbum(id, "account")}
        />
      )}

      {photos.status === "error" && (
        <p role="alert" className="paper mt-8 max-w-lg rounded-2xl p-4 text-berry">
          {photos.error}
        </p>
      )}

      {photos.status === "ready" && list.length === 0 && (
        <section className="paper mx-auto mt-10 max-w-md rounded-[28px] px-6 py-8 text-center" data-testid="album-empty">
          <p className="hand text-3xl font-semibold text-ink">nothing pinned up yet</p>
          <p className="mt-2 text-ink/70">
            {onDevice ? "Take a strip in the booth and press “Save to album”." : "Open an album on this device and press “Back up to my account”."}
          </p>
          <PrimaryButton onClick={() => onGo("booth")} className="mt-5">
            <Camera className="size-5" /> Enter the Booth
          </PrimaryButton>
        </section>
      )}

      {list.length > 0 && (
        <section aria-label="Photos" className="mt-8">
          <div aria-hidden className="mx-2 h-3 rounded-full border-b-2 border-dashed border-ink/40" />
          <ul className="-mt-1 flex flex-wrap justify-center gap-x-6 gap-y-8 sm:justify-start" data-testid="album-photos">
            {list.map((p, i) => (
              <li key={p.id} className="flex w-[116px] flex-col items-center" style={{ transform: `rotate(${TILTS[i % TILTS.length]}deg)` }}>
                <span aria-hidden className="h-4 w-2.5 rounded-sm border-2 border-ink bg-gold" />
                <button
                  onClick={() => setOpenId(p.id)}
                  className="focus-ring -mt-1 block transition hover:-translate-y-1"
                  aria-label={`Open photo${p.caption ? `: ${p.caption}` : ""}`}
                >
                  <img src={p.thumb} alt={p.caption || "Photo strip"} className="w-[104px] border-2 border-ink bg-paper-light shadow-[3px_3px_0_var(--color-ink)]" />
                </button>
                {onDevice && backedUp.has(p.contentHash) && (
                  <span className="mt-1 flex items-center gap-1 text-xs font-semibold text-frost-deep" data-testid="backed-up">
                    <CloudCheck className="size-3.5" /> backed up
                  </span>
                )}
                {album.coverPhotoId === p.id && <span className="hand mt-1 text-base font-semibold text-berry">cover ★</span>}
                {p.caption && <span className="hand mt-1 line-clamp-2 text-center text-lg leading-tight text-ink">{p.caption}</span>}
              </li>
            ))}
          </ul>
        </section>
      )}

      <PhotoViewer
        key={openId ?? "none"}
        source={source}
        photo={open}
        album={album}
        albums={albums.status === "ready" ? albums.data : []}
        backedUp={!!open && backedUp.has(open.contentHash)}
        canBackUp={onDevice && !!userId}
        onClose={() => setOpenId(null)}
      />

      {!onDevice && <ShareDialog open={sharing} album={album} onClose={() => setSharing(false)} />}
      <NameDialog
        open={renaming}
        title="Rename album"
        action="Save name"
        initial={album.name}
        onClose={() => setRenaming(false)}
        onSubmit={async (name) => {
          await source.renameAlbum(album.id, name);
          setRenaming(false);
        }}
      />
      <DeleteAlbumDialog
        open={deleting}
        name={album.name}
        count={album.count}
        where={onDevice ? "this device" : "your account"}
        onClose={() => setDeleting(false)}
        onDelete={async (deletePhotos) => {
          await source.deleteAlbum(album.id, { deletePhotos });
          setDeleting(false);
          onBack();
        }}
      />
    </>
  );
}

interface DeleteProps {
  open: boolean;
  name: string;
  count: number;
  where: string;
  onClose: () => void;
  onDelete: (deletePhotos: boolean) => Promise<void>;
}

function DeleteAlbumDialog(props: DeleteProps) {
  return (
    <Dialog open={props.open} onClose={props.onClose} title={`Delete “${props.name}”?`} testId="delete-album">
      <DeleteAlbumBody {...props} />
    </Dialog>
  );
}

function DeleteAlbumBody({ count, where, onClose, onDelete }: DeleteProps) {
  const [alsoPhotos, setAlsoPhotos] = useState(false);
  const [error, setError] = useState<string | null>(null);

  return (
    <>
      <p className="mt-3 text-ink/75">
        {count === 0
          ? "This album is empty."
          : alsoPhotos
            ? `Its ${count} ${count === 1 ? "photo" : "photos"} will be deleted from ${where} too. This can't be undone.`
            : `Its ${count} ${count === 1 ? "photo moves" : "photos move"} to “${DEFAULT_ALBUM_NAME}”.`}
      </p>
      {count > 0 && (
        <label className="mt-4 flex items-center gap-2.5 text-sm font-medium text-ink">
          <input type="checkbox" checked={alsoPhotos} onChange={(e) => setAlsoPhotos(e.target.checked)} className="size-4 accent-[var(--color-berry)]" />
          Also delete the photos
        </label>
      )}
      {error && (
        <p role="alert" className="mt-3 text-sm font-medium text-berry">
          {error}
        </p>
      )}
      <div className="mt-6 flex gap-3">
        <SecondaryButton onClick={onClose} className="flex-1">
          Keep it
        </SecondaryButton>
        <PrimaryButton
          className="flex-1"
          onClick={() => onDelete(alsoPhotos).catch((e: unknown) => setError(e instanceof Error ? e.message : String(e)))}
        >
          Delete album
        </PrimaryButton>
      </div>
    </>
  );
}
