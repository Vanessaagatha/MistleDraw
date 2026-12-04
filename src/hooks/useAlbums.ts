import { useCallback, useEffect, useState } from "react";
import { listAlbums, listPhotos, recentPhotos, subscribeAlbums, type AlbumSummary, type Photo } from "../lib/album/albumStore";

type Load<T> = { status: "loading" } | { status: "ready"; data: T } | { status: "error"; error: string };

/** Loads something from the album store and reloads it whenever albums change (in any tab). */
function useAlbumQuery<T>(load: () => Promise<T>): Load<T> {
  const [state, setState] = useState<Load<T>>({ status: "loading" });
  useEffect(() => {
    let alive = true;
    const run = () =>
      load().then(
        (data) => alive && setState({ status: "ready", data }),
        (err: unknown) => alive && setState({ status: "error", error: err instanceof Error ? err.message : String(err) }),
      );
    run();
    const off = subscribeAlbums(run);
    return () => {
      alive = false;
      off();
    };
  }, [load]);
  return state;
}

export function useAlbumList() {
  return useAlbumQuery(listAlbums);
}

export function useAlbumPhotos(albumId: string | null) {
  const load = useCallback(() => (albumId ? listPhotos(albumId) : Promise.resolve([] as Photo[])), [albumId]);
  return useAlbumQuery(load);
}

/** Newest saved strips for the home booth window. Empty (not an error) if storage is unavailable. */
export function useRecentThumbs(limit: number) {
  const load = useCallback(() => recentPhotos(limit).catch(() => [] as Photo[]), [limit]);
  const state = useAlbumQuery(load);
  return state.status === "ready" ? state.data.map((p) => p.thumb) : [];
}

export type { AlbumSummary, Photo };
