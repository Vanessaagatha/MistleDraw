import { HardDrive } from "lucide-react";
import { useEffect, useState } from "react";
import { storageEstimate } from "../../lib/album/albumStore";
import { formatBytes } from "../../lib/album/format";
import { Snowfall } from "../effects/Snowfall";
import { MainNav, type NavTarget } from "../ui/MainNav";
import { AlbumDetail } from "./AlbumDetail";
import { AlbumShelf } from "./AlbumShelf";

/** My Album: a shelf of albums (#/album) or one album (#/album?a=<id>). Everything lives on this device. */
export function AlbumPage({ albumId, onGo, onOpenAlbum }: { albumId: string | null; onGo: (to: NavTarget) => void; onOpenAlbum: (id: string | null) => void }) {
  const [usage, setUsage] = useState<number | null>(null);
  useEffect(() => {
    storageEstimate().then((e) => setUsage(e?.usage ?? null));
  }, [albumId]);

  return (
    <div className="relative min-h-dvh overflow-x-hidden bg-paper pb-28 lg:pb-12">
      <div className="pointer-events-none fixed inset-0">
        <Snowfall density={0.25} tone="light" />
      </div>
      <MainNav current="album" onGo={onGo} />

      <main className="relative z-10 mx-auto max-w-4xl px-4 pt-8 sm:px-6 sm:pt-10">
        {albumId ? <AlbumDetail albumId={albumId} onBack={() => onOpenAlbum(null)} onGo={onGo} /> : <AlbumShelf onOpen={onOpenAlbum} />}

        <p className="mt-12 flex max-w-xl items-start gap-2 text-sm text-ink/65" data-testid="storage-note">
          <HardDrive className="mt-0.5 size-4 shrink-0 text-frost-deep" />
          <span>
            Albums are saved only in this browser on this device{usage !== null ? ` (using ${formatBytes(usage)})` : ""}. Nothing is uploaded. Clearing your
            browser's site data deletes them, so download the strips you love. Backing up to an account is coming soon.
          </span>
        </p>
      </main>
    </div>
  );
}
