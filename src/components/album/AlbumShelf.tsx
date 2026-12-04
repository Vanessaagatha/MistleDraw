import { Plus, Trash2 } from "lucide-react";
import { useState } from "react";
import { useAlbumList } from "../../hooks/useAlbums";
import type { AlbumSource } from "../../lib/album/source";
import { CLOUD_PHOTO_LIMIT } from "../../lib/cloud/cloudStore";
import { requestImport } from "../../lib/cloud/importOffer";
import { clearStripThumbs, loadStripThumbs } from "../../lib/booth/gallery";
import { NameDialog } from "./NameDialog";

const TILTS = [-2.5, 1.8, -1.2, 2.4, -1.8, 1.2];

/** The shelf: every album as a little taped-up scrapbook cover, plus "New album". */
export function AlbumShelf({ source, onOpen }: { source: AlbumSource; onOpen: (id: string) => void }) {
  const albums = useAlbumList(source);
  const inAccount = source.where === "account";
  const [creating, setCreating] = useState(false);
  const [legacy, setLegacy] = useState(() => (inAccount ? [] : loadStripThumbs()));
  const total = albums.status === "ready" ? albums.data.reduce((n, a) => n + a.count, 0) : 0;

  return (
    <>
      <p className="hand text-2xl font-semibold text-berry">my album</p>
      <h1 className="mt-1 text-3xl font-semibold text-ink sm:text-4xl">{inAccount ? "In your account" : "Your albums"}</h1>
      {inAccount && albums.status === "ready" && (
        <p className="mt-1 text-sm text-ink/70">
          <span data-testid="cloud-usage">{total} of {CLOUD_PHOTO_LIMIT} photos backed up</span> ·{" "}
          <button onClick={requestImport} className="focus-ring rounded-full font-semibold text-berry underline-offset-4 hover:underline">
            Move photos from this device
          </button>
        </p>
      )}

      {albums.status === "loading" && <p className="mt-8 text-ink/70">Opening your albums…</p>}
      {albums.status === "error" && (
        <p role="alert" className="paper mt-8 max-w-lg rounded-2xl p-4 text-berry">
          {inAccount
            ? albums.error
            : `Albums can't be opened in this browser: ${albums.error} Your strips can still be downloaded from the booth.`}
        </p>
      )}

      {albums.status === "ready" && (
        <ul className="mt-8 grid grid-cols-2 gap-x-5 gap-y-8 sm:grid-cols-3 lg:grid-cols-4" data-testid="album-shelf">
          {albums.data.map((a, i) => (
            <li key={a.id} style={{ transform: `rotate(${TILTS[i % TILTS.length]}deg)` }}>
              <button
                onClick={() => onOpen(a.id)}
                className="focus-ring group block w-full rounded-[22px] text-left"
                aria-label={`${a.name}, ${a.count} ${a.count === 1 ? "photo" : "photos"}`}
              >
                <span className="paper relative block aspect-[4/5] overflow-hidden rounded-[22px] p-3 transition group-hover:-translate-y-1">
                  <span aria-hidden className="absolute left-1/2 top-1 z-10 h-4 w-12 -translate-x-1/2 -rotate-3 bg-gold/70" />
                  {a.coverThumb ? (
                    <img src={a.coverThumb} alt="" className="mx-auto h-full w-auto border-2 border-ink object-contain" />
                  ) : (
                    <span className="hand grid h-full place-items-center rounded-2xl border-2 border-dashed border-ink/30 text-center text-xl text-ink/70">
                      no photos yet
                    </span>
                  )}
                </span>
                <span className="mt-2 line-clamp-2 block break-words px-1 text-lg font-semibold leading-snug text-ink">{a.name}</span>
                <span className="block px-1 text-sm text-ink/70">
                  {a.count} {a.count === 1 ? "photo" : "photos"}
                </span>
              </button>
            </li>
          ))}
          <li>
            <button
              onClick={() => setCreating(true)}
              className="focus-ring grid aspect-[4/5] w-full place-items-center rounded-[22px] border-2 border-dashed border-ink/50 text-ink/70 transition hover:border-berry hover:text-berry"
            >
              <span className="flex flex-col items-center gap-1">
                <Plus className="size-8" />
                <span className="hand text-2xl font-semibold">New album</span>
              </span>
            </button>
          </li>
        </ul>
      )}

      {legacy.length > 0 && (
        <section className="mt-12" aria-label="Earlier previews">
          <div className="flex flex-wrap items-center gap-3">
            <h2 className="text-lg font-semibold text-ink">Earlier previews</h2>
            <button
              onClick={() => {
                clearStripThumbs();
                setLegacy([]);
              }}
              className="focus-ring flex items-center gap-1 rounded-full px-2 text-sm text-ink/70 hover:text-berry"
            >
              <Trash2 className="size-4" /> Remove
            </button>
          </div>
          <p className="mt-1 max-w-xl text-sm text-ink/70">Tiny previews the booth kept before albums existed. The full strips are in your downloads.</p>
          <ul className="mt-3 flex flex-wrap gap-3">
            {legacy.map((src, i) => (
              <li key={i}>
                <img src={src} alt={`Earlier strip preview ${i + 1}`} className="w-14 border-2 border-ink/70" />
              </li>
            ))}
          </ul>
        </section>
      )}

      <NameDialog
        open={creating}
        title="New album"
        action="Create album"
        initial=""
        onClose={() => setCreating(false)}
        onSubmit={async (name) => {
          const a = await source.createAlbum(name);
          setCreating(false);
          onOpen(a.id);
        }}
      />
    </>
  );
}
