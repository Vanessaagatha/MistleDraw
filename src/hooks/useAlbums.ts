import { useCallback, useEffect, useState } from "react";
import { recentPhotos, subscribeAlbums, type AlbumSummary, type Photo } from "../lib/album/albumStore";
import { deviceSource, type AlbumSource } from "../lib/album/source";
import { cloudHashes, subscribeCloud } from "../lib/cloud/cloudStore";

type Load<T> = { status: "loading" } | { status: "ready"; data: T } | { status: "error"; error: string };

/** Loads something from an album store and reloads it whenever that store changes. */
function useAlbumQuery<T>(load: () => Promise<T>, subscribe: (fn: () => void) => () => void): Load<T> {
  const [state, setState] = useState<Load<T>>({ status: "loading" });
  useEffect(() => {
    let alive = true;
    const run = () =>
      load().then(
        (data) => alive && setState({ status: "ready", data }),
        (err: unknown) => alive && setState({ status: "error", error: err instanceof Error ? err.message : String(err) }),
      );
    run();
    const off = subscribe(run);
    return () => {
      alive = false;
      off();
    };
  }, [load, subscribe]);
  return state;
}

export function useAlbumList(source: AlbumSource = deviceSource) {
  return useAlbumQuery(source.listAlbums, source.subscribe);
}

export function useAlbumPhotos(albumId: string | null, source: AlbumSource = deviceSource) {
  const load = useCallback(() => (albumId ? source.listPhotos(albumId) : Promise.resolve([] as Photo[])), [albumId, source]);
  return useAlbumQuery(load, source.subscribe);
}

/** Newest saved strips for the home booth window. Empty (not an error) if storage is unavailable. */
export function useRecentThumbs(limit: number) {
  const load = useCallback(() => recentPhotos(limit).catch(() => [] as Photo[]), [limit]);
  const state = useAlbumQuery(load, subscribeAlbums);
  return state.status === "ready" ? state.data.map((p) => p.thumb) : [];
}

const noHashes = () => Promise.resolve(new Set<string>());
const noSubscribe = () => () => {};

/**
 * Which images are already backed up in the signed-in account (by content hash).
 * `userId` null (signed out): nothing is backed up. Never throws: unknown counts as "not backed up".
 */
export function useBackedUp(userId: string | null): Set<string> {
  // userId is in the deps so switching accounts reloads.
  const load = useCallback(() => (userId ? cloudHashes().catch(() => new Set<string>()) : noHashes()), [userId]);
  const state = useAlbumQuery(load, userId ? subscribeCloud : noSubscribe);
  return state.status === "ready" ? state.data : EMPTY;
}
const EMPTY = new Set<string>();

export type { AlbumSummary, Photo };
