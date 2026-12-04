import { Cloud, HardDrive, Smartphone } from "lucide-react";
import { useEffect, useState } from "react";
import { useAuth } from "../../hooks/useAuth";
import { storageEstimate } from "../../lib/album/albumStore";
import { formatBytes } from "../../lib/album/format";
import { sourceFor, type Where } from "../../lib/album/source";
import { CLOUD_PHOTO_LIMIT } from "../../lib/cloud/cloudStore";
import { Snowfall } from "../effects/Snowfall";
import { PrimaryButton } from "../ui/Buttons";
import { MainNav, type NavTarget } from "../ui/MainNav";
import { AlbumDetail } from "./AlbumDetail";
import { AlbumShelf } from "./AlbumShelf";

export type OpenAlbum = (id: string | null, where: Where) => void;

/**
 * My Album: a shelf of albums (#/album) or one album (#/album?a=<id>), either on this device
 * or, once signed in, in the account (&in=account).
 */
export function AlbumPage({ albumId, where, onGo, onOpenAlbum }: { albumId: string | null; where: Where; onGo: (to: NavTarget) => void; onOpenAlbum: OpenAlbum }) {
  const auth = useAuth();
  const signedIn = auth.status === "signed-in" && !!auth.user;
  const place: Where = where === "account" && signedIn ? "account" : "device";
  const [usage, setUsage] = useState<number | null>(null);
  useEffect(() => {
    if (place === "device") storageEstimate().then((e) => setUsage(e?.usage ?? null));
  }, [albumId, place]);

  const source = sourceFor(place);
  const userId = auth.user?.id ?? null;
  const open = (id: string | null) => onOpenAlbum(id, place);

  return (
    <div className="relative min-h-dvh overflow-x-hidden bg-paper pb-28 lg:pb-12">
      <div className="pointer-events-none fixed inset-0">
        <Snowfall density={0.25} tone="light" />
      </div>
      <MainNav current="album" onGo={onGo} />

      <main className="relative z-10 mx-auto max-w-4xl px-4 pt-8 sm:px-6 sm:pt-10">
        {auth.status !== "disabled" && !albumId && (
          <div role="tablist" aria-label="Where albums live" className="paper-soft mb-6 grid w-full max-w-sm grid-cols-2 rounded-full p-1">
            {(
              [
                ["device", "On this device", <Smartphone key="d" className="size-4" />],
                ["account", "In my account", <Cloud key="a" className="size-4" />],
              ] as const
            ).map(([w, label, icon]) => (
              <button
                key={w}
                role="tab"
                aria-selected={where === w}
                onClick={() => onOpenAlbum(null, w)}
                className={`focus-ring flex items-center justify-center gap-1.5 rounded-full py-1.5 text-sm font-semibold transition ${where === w ? "bg-ink text-paper-light" : "text-ink/70 hover:text-ink"}`}
              >
                {icon} {label}
              </button>
            ))}
          </div>
        )}

        {where === "account" && !signedIn ? (
          auth.status === "loading" ? (
            <p className="text-ink/60">Checking your sign-in…</p>
          ) : (
            <section className="paper max-w-md rounded-[28px] px-6 py-8 text-center" data-testid="account-signed-out">
              <Cloud className="mx-auto size-10 text-frost-deep" />
              <h1 className="mt-2 text-2xl font-semibold text-ink">Back up your albums</h1>
              <p className="mt-2 text-ink/70">Sign in to keep copies of your strips in your own private account, and open them on any device.</p>
              <PrimaryButton onClick={() => onGo("account")} className="mt-5">
                Sign in
              </PrimaryButton>
            </section>
          )
        ) : albumId ? (
          <AlbumDetail key={`${place}:${userId}`} albumId={albumId} source={source} userId={userId} onBack={() => open(null)} onOpenAlbum={onOpenAlbum} onGo={onGo} />
        ) : (
          <AlbumShelf key={`${place}:${userId}`} source={source} onOpen={open} />
        )}

        <p className="mt-12 flex max-w-xl items-start gap-2 text-sm text-ink/65" data-testid="storage-note">
          {place === "account" ? (
            <>
              <Cloud className="mt-0.5 size-4 shrink-0 text-frost-deep" />
              <span>
                These are private copies in your account: only you can see them. Each account keeps up to {CLOUD_PHOTO_LIMIT} photos. Deleting here doesn't touch the
                copies on your devices.
              </span>
            </>
          ) : (
            <>
              <HardDrive className="mt-0.5 size-4 shrink-0 text-frost-deep" />
              <span>
                Albums are saved only in this browser on this device{usage !== null ? ` (using ${formatBytes(usage)})` : ""}. Nothing is uploaded unless you press
                Back up. Clearing your browser's site data deletes them, so download or back up the strips you love.
              </span>
            </>
          )}
        </p>
      </main>
    </div>
  );
}
