import { Download, Lock, MailOpen } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { downloadBlob } from "../../lib/booth/scene";
import { getSharedAlbum, getSharedPhotoUrls, ShareError, type SharedAlbum, type SharedPhoto } from "../../lib/cloud/shares";
import { Snowfall } from "../effects/Snowfall";
import { Dialog } from "../studio/Dialog";
import { PrimaryButton, SecondaryButton } from "../ui/Buttons";
import { Logo } from "../ui/Logo";
import { Envelope } from "./Envelope";

type State = { kind: "loading" } | { kind: "error"; error: ShareError } | { kind: "ready"; album: SharedAlbum };

const TILTS = [-3, 2, -1.5, 3, -2, 1];
const day = (t: number) => new Date(t).toLocaleDateString(undefined, { day: "numeric", month: "long" });

/**
 * What someone sees when they open a shared album link (#/shared?t=…): a doodle envelope from the
 * sender, which opens to the album. No account needed; nothing here can change the album.
 * Previews come with the album; full-size photos use 5-minute signed URLs, refreshed when needed.
 */
export function SharedAlbumPage({ token, onHome }: { token: string; onHome: () => void }) {
  const [state, setState] = useState<State>({ kind: "loading" });
  const [opened, setOpened] = useState(false);
  const [viewing, setViewing] = useState<SharedPhoto | null>(null);

  useEffect(() => {
    let alive = true;
    getSharedAlbum(token).then(
      (album) => alive && setState({ kind: "ready", album }),
      (err: unknown) => alive && setState({ kind: "error", error: err instanceof ShareError ? err : new ShareError("offline", "Couldn't open the album.") }),
    );
    return () => {
      alive = false;
    };
  }, [token]);

  // Signed URLs for full-size photos: fetched on demand, reused until they're about to expire.
  const urls = useRef<{ map: Map<string, string>; expiresAt: number } | null>(null);
  const fullUrl = useCallback(
    async (id: string) => {
      if (!urls.current || urls.current.expiresAt < Date.now()) {
        const r = await getSharedPhotoUrls(token);
        urls.current = { map: r.urls, expiresAt: r.expiresAt };
      }
      return urls.current.map.get(id) ?? null;
    },
    [token],
  );

  return (
    <div className="relative min-h-dvh overflow-x-hidden bg-paper pb-16">
      <div className="pointer-events-none fixed inset-0">
        <Snowfall density={0.3} tone="light" />
      </div>
      <header className="relative z-10 mx-auto flex max-w-4xl items-center justify-between gap-3 px-4 pt-5 sm:px-6">
        <button onClick={onHome} className="focus-ring rounded-full" aria-label="MistleDraw home">
          <Logo />
        </button>
        <SecondaryButton onClick={onHome} className="!px-4 !py-2 text-sm">
          Make your own
        </SecondaryButton>
      </header>

      <main className="relative z-10 mx-auto max-w-4xl px-4 pt-8 sm:px-6" data-testid="shared-album">
        {state.kind === "loading" && (
          <div className="pt-16 text-center">
            <Envelope open={false} width={260} label="A sealed envelope" className="animate-pulse" />
            <p className="hand mt-4 text-2xl text-ink/70">opening your Christmas mail…</p>
          </div>
        )}

        {state.kind === "error" && (
          <section className="paper mx-auto mt-10 max-w-md rounded-[28px] px-6 py-8 text-center" role="alert" data-testid="shared-error">
            <Envelope open={false} width={200} label="A sealed envelope" />
            <h1 className="mt-5 text-2xl font-semibold text-ink">{state.error.kind === "expired" ? "This link has ended" : "This album can't be opened"}</h1>
            <p className="mt-2 text-ink/70">
              {state.error.message}
              {state.error.kind === "expired" && " Ask the person who sent it for a new one."}
            </p>
            <PrimaryButton onClick={onHome} className="mt-5">
              Visit MistleDraw
            </PrimaryButton>
          </section>
        )}

        {state.kind === "ready" && (
          <div className={opened ? "mt-16" : "mt-24"}>
            <Envelope open={opened} width={260} label={opened ? "An open envelope" : `A sealed envelope from ${state.album.from}`}>
              {state.album.photos[0] ? (
                <img src={state.album.photos[0].thumb} alt="" className="mx-auto h-full w-auto border-2 border-ink object-contain" />
              ) : (
                <span className="hand grid h-full place-items-center text-lg">✦</span>
              )}
            </Envelope>
          </div>
        )}

        {state.kind === "ready" && !opened && (
          <section className="text-center">
            <p className="hand mt-6 text-3xl font-semibold text-berry">from {state.album.from}, with love</p>
            <p className="mt-1 text-ink/70">a little Christmas album for you</p>
            <PrimaryButton autoFocus onClick={() => setOpened(true)} className="mt-5">
              <MailOpen className="size-5" /> Open it
            </PrimaryButton>
          </section>
        )}

        {state.kind === "ready" && opened && (
          <>
            <p className="hand mt-6 text-center text-2xl font-semibold text-berry">shared by {state.album.from}</p>
            <h1 className="mt-1 break-words text-center text-3xl font-semibold text-ink sm:text-4xl">{state.album.album}</h1>
            <p className="mt-1 text-center text-sm text-ink/70">
              {state.album.photos.length} {state.album.photos.length === 1 ? "photo" : "photos"} · this link works until {day(state.album.expiresAt)}
            </p>

            {state.album.photos.length === 0 ? (
              <p className="hand mt-10 text-center text-2xl text-ink/70">no photos in here yet</p>
            ) : (
              <section aria-label="Photos" className="mt-8">
                <div aria-hidden className="mx-2 h-3 rounded-full border-b-2 border-dashed border-ink/40" />
                <ul className="-mt-1 flex flex-wrap justify-center gap-x-6 gap-y-8" data-testid="shared-photos">
                  {state.album.photos.map((p, i) => (
                    <li key={p.id} className="flex w-[116px] flex-col items-center" style={{ transform: `rotate(${TILTS[i % TILTS.length]}deg)` }}>
                      <span aria-hidden className="h-4 w-2.5 rounded-sm border-2 border-ink bg-gold" />
                      <button onClick={() => setViewing(p)} className="focus-ring -mt-1 block transition hover:-translate-y-1" aria-label={`Open photo${p.caption ? `: ${p.caption}` : ""}`}>
                        <img src={p.thumb} alt={p.caption || "Photo strip"} className="w-[104px] border-2 border-ink bg-paper-light shadow-[3px_3px_0_var(--color-ink)]" />
                      </button>
                      {p.caption && <span className="hand mt-1 line-clamp-2 text-center text-lg leading-tight text-ink">{p.caption}</span>}
                    </li>
                  ))}
                </ul>
              </section>
            )}
          </>
        )}

        <p className="mx-auto mt-14 flex max-w-xl items-start gap-2 text-sm text-ink/70">
          <Lock className="mt-0.5 size-4 shrink-0 text-frost-deep" />
          <span>Only people with this link can see this album, and only until it ends or is turned off. The photos aren't public anywhere else.</span>
        </p>
      </main>

      {state.kind === "ready" && (
        <Dialog open={!!viewing} onClose={() => setViewing(null)} title={viewing?.caption || "Photo strip"} testId="shared-viewer" wide>
          {viewing && <SharedPhotoView key={viewing.id} photo={viewing} album={state.album.album} fullUrl={fullUrl} />}
        </Dialog>
      )}
    </div>
  );
}

function SharedPhotoView({ photo, album, fullUrl }: { photo: SharedPhoto; album: string; fullUrl: (id: string) => Promise<string | null> }) {
  const [url, setUrl] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let alive = true;
    fullUrl(photo.id).then(
      (u) => alive && (u ? setUrl(u) : setNote("This photo is no longer in the album.")),
      (err: unknown) => alive && setNote(err instanceof Error ? err.message : String(err)),
    );
    return () => {
      alive = false;
    };
  }, [photo.id, fullUrl]);

  const download = async () => {
    setBusy(true);
    try {
      const u = await fullUrl(photo.id); // fresh if the old one expired
      const res = u ? await fetch(u) : null;
      if (!res?.ok) throw new Error();
      const slug = album.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 40) || "album";
      downloadBlob(await res.blob(), `mistledraw-${slug}.jpg`);
    } catch {
      setNote("Couldn't download the photo. Try again.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="mt-4 flex flex-col items-center gap-4">
      <img
        src={url ?? photo.thumb}
        alt={photo.caption || "Photo strip"}
        className={`max-h-[62dvh] w-auto max-w-full border-2 border-ink shadow-[3px_3px_0_var(--color-ink)] ${url ? "" : "opacity-70"}`}
        data-testid={url ? "shared-full-image" : undefined}
      />
      {note ? (
        <p role="status" className="text-center text-sm text-ink/70">
          {note}
        </p>
      ) : (
        <SecondaryButton onClick={download} disabled={!url || busy} className="!px-4 !py-2 text-sm">
          <Download className="size-4" /> {busy ? "Downloading…" : "Download"}
        </SecondaryButton>
      )}
      <p className="text-xs text-ink/70">
        {photo.shots} frames · {new Date(photo.takenAt).toLocaleDateString()}
      </p>
    </div>
  );
}
