import { isQuotaError, reqToPromise, tx } from "./db";

/**
 * Albums on this device (IndexedDB). Plain TypeScript, no React.
 * Every change notifies listeners in this tab and, through a BroadcastChannel, in other tabs.
 */

export const DEFAULT_ALBUM_NAME = "My Christmas Memories";
export const MAX_NAME = 60;
export const MAX_CAPTION = 200;

export interface Album {
  id: string;
  name: string;
  createdAt: number;
  updatedAt: number;
  coverPhotoId: string | null;
  /** The default album always exists and can't be deleted. */
  isDefault: boolean;
}

export type PhotoStyle = "original" | "doodle";

export interface Photo {
  id: string;
  albumId: string;
  createdAt: number;
  caption: string;
  style: PhotoStyle;
  /** Frames in the strip (3 or 4). */
  shots: number;
  width: number;
  height: number;
  bytes: number;
  /** SHA-256 of the JPEG: the same strip is never stored twice. */
  contentHash: string;
  /** Small JPEG data URL for lists and the home window. */
  thumb: string;
}

export interface AlbumSummary extends Album {
  count: number;
  coverThumb: string | null;
}

export class AlbumError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "AlbumError";
  }
}

// ---------------------------------------------------------------- change events

type Listener = () => void;
const listeners = new Set<Listener>();
const channel = typeof BroadcastChannel !== "undefined" ? new BroadcastChannel("mistledraw-album") : null;
if (channel) channel.onmessage = () => listeners.forEach((l) => l());

export function subscribeAlbums(fn: Listener) {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}

function changed() {
  listeners.forEach((l) => l());
  channel?.postMessage("changed");
}

// ---------------------------------------------------------------- helpers

const newId = () => crypto.randomUUID();

export function cleanName(name: string) {
  const n = name.replace(/\s+/g, " ").trim();
  if (!n) throw new AlbumError("Give the album a name.");
  if (n.length > MAX_NAME) throw new AlbumError(`Album names can be up to ${MAX_NAME} characters.`);
  return n;
}

export function cleanCaption(caption: string) {
  const c = caption.replace(/\s+/g, " ").trim();
  if (c.length > MAX_CAPTION) throw new AlbumError(`Captions can be up to ${MAX_CAPTION} characters.`);
  return c;
}

export async function sha256(blob: Blob) {
  const digest = await crypto.subtle.digest("SHA-256", await blob.arrayBuffer());
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, "0")).join("");
}

function friendly(err: unknown): never {
  if (err instanceof AlbumError) throw err;
  if (isQuotaError(err)) throw new AlbumError("This device is out of space for photos. Download or delete some photos, then try again.");
  throw err;
}

/** Ask the browser not to evict our data under storage pressure (best effort; Safari may still clear it). */
export async function requestPersistence() {
  try {
    if (navigator.storage?.persisted && (await navigator.storage.persisted())) return true;
    return (await navigator.storage?.persist?.()) ?? false;
  } catch {
    return false;
  }
}

export async function storageEstimate(): Promise<{ usage: number; quota: number } | null> {
  try {
    const e = await navigator.storage?.estimate?.();
    return e && typeof e.usage === "number" && typeof e.quota === "number" ? { usage: e.usage, quota: e.quota } : null;
  } catch {
    return null;
  }
}

// ---------------------------------------------------------------- albums

/** Returns the default album, creating it on first use. */
export async function ensureDefaultAlbum(): Promise<Album> {
  let created = false;
  const album = await tx(["albums"], "readwrite", async (t) => {
    const all = await reqToPromise(t.objectStore("albums").getAll() as IDBRequest<Album[]>);
    const existing = all.find((a) => a.isDefault);
    if (existing) return existing;
    const now = Date.now();
    const a: Album = { id: newId(), name: DEFAULT_ALBUM_NAME, createdAt: now, updatedAt: now, coverPhotoId: null, isDefault: true };
    t.objectStore("albums").add(a);
    created = true;
    return a;
  });
  if (created) changed();
  return album;
}

export async function listAlbums(): Promise<AlbumSummary[]> {
  await ensureDefaultAlbum();
  return tx(["albums", "photos"], "readonly", async (t) => {
    const albums = await reqToPromise(t.objectStore("albums").getAll() as IDBRequest<Album[]>);
    const photos = await reqToPromise(t.objectStore("photos").getAll() as IDBRequest<Photo[]>);
    const byAlbum = new Map<string, Photo[]>();
    for (const p of photos) byAlbum.set(p.albumId, [...(byAlbum.get(p.albumId) ?? []), p]);
    return albums
      .map((a) => {
        const own = (byAlbum.get(a.id) ?? []).sort((x, y) => y.createdAt - x.createdAt);
        const cover = own.find((p) => p.id === a.coverPhotoId) ?? own[0] ?? null;
        return { ...a, count: own.length, coverThumb: cover?.thumb ?? null };
      })
      .sort((a, b) => Number(b.isDefault) - Number(a.isDefault) || b.updatedAt - a.updatedAt);
  });
}

export async function getAlbum(id: string): Promise<Album | null> {
  return tx(["albums"], "readonly", async (t) => (await reqToPromise(t.objectStore("albums").get(id) as IDBRequest<Album | undefined>)) ?? null);
}

export async function createAlbum(name: string): Promise<Album> {
  const clean = cleanName(name);
  const now = Date.now();
  const album: Album = { id: newId(), name: clean, createdAt: now, updatedAt: now, coverPhotoId: null, isDefault: false };
  await tx(["albums"], "readwrite", (t) => {
    t.objectStore("albums").add(album);
  }).catch(friendly);
  changed();
  return album;
}

async function updateAlbum(id: string, patch: (a: Album) => Album) {
  await tx(["albums"], "readwrite", async (t) => {
    const store = t.objectStore("albums");
    const a = await reqToPromise(store.get(id) as IDBRequest<Album | undefined>);
    if (!a) throw new AlbumError("That album no longer exists.");
    store.put({ ...patch(a), updatedAt: Date.now() });
  }).catch(friendly);
  changed();
}

export async function renameAlbum(id: string, name: string) {
  const clean = cleanName(name);
  await updateAlbum(id, (a) => ({ ...a, name: clean }));
}

export const setCover = (albumId: string, photoId: string) => updateAlbum(albumId, (a) => ({ ...a, coverPhotoId: photoId }));

/**
 * Deletes an album. Its photos move to the default album, unless `deletePhotos` is set.
 * The default album can't be deleted.
 */
export async function deleteAlbum(id: string, { deletePhotos = false } = {}) {
  const fallback = await ensureDefaultAlbum();
  if (id === fallback.id) throw new AlbumError(`"${DEFAULT_ALBUM_NAME}" can't be deleted.`);
  await tx(["albums", "photos", "files"], "readwrite", async (t) => {
    const photos = await reqToPromise(t.objectStore("photos").index("albumId").getAll(id) as IDBRequest<Photo[]>);
    for (const p of photos) {
      if (deletePhotos) {
        t.objectStore("photos").delete(p.id);
        t.objectStore("files").delete(p.id);
      } else t.objectStore("photos").put({ ...p, albumId: fallback.id });
    }
    t.objectStore("albums").delete(id);
    if (!deletePhotos && photos.length) {
      const fb = await reqToPromise(t.objectStore("albums").get(fallback.id) as IDBRequest<Album>);
      t.objectStore("albums").put({ ...fb, updatedAt: Date.now() });
    }
  }).catch(friendly);
  changed();
}

// ---------------------------------------------------------------- photos

export async function listPhotos(albumId: string): Promise<Photo[]> {
  return tx(["photos"], "readonly", async (t) => {
    const photos = await reqToPromise(t.objectStore("photos").index("albumId").getAll(albumId) as IDBRequest<Photo[]>);
    return photos.sort((a, b) => b.createdAt - a.createdAt);
  });
}

/** Newest photos across every album (for the home booth window). */
export async function recentPhotos(limit: number): Promise<Photo[]> {
  return tx(["photos"], "readonly", async (t) => {
    const photos = await reqToPromise(t.objectStore("photos").getAll() as IDBRequest<Photo[]>);
    return photos.sort((a, b) => b.createdAt - a.createdAt).slice(0, limit);
  });
}

export interface NewPhoto {
  blob: Blob;
  thumb: string;
  width: number;
  height: number;
  shots: number;
  albumId: string;
  caption?: string;
  style?: PhotoStyle;
}

/**
 * Saves a strip. If the same image is already stored, nothing is duplicated and the
 * existing photo is returned with `duplicate: true`.
 */
export async function savePhoto(input: NewPhoto): Promise<{ photo: Photo; duplicate: boolean }> {
  if (input.blob.type !== "image/jpeg") throw new AlbumError("Only JPEG strips can be saved.");
  const contentHash = await sha256(input.blob); // before the transaction: awaiting non-IDB work would end it
  const caption = cleanCaption(input.caption ?? "");
  const result = await tx(["albums", "photos", "files"], "readwrite", async (t) => {
    const existing = await reqToPromise(t.objectStore("photos").index("contentHash").get(contentHash) as IDBRequest<Photo | undefined>);
    if (existing) return { photo: existing, duplicate: true };
    const album = await reqToPromise(t.objectStore("albums").get(input.albumId) as IDBRequest<Album | undefined>);
    if (!album) throw new AlbumError("That album no longer exists.");
    const photo: Photo = {
      id: newId(),
      albumId: album.id,
      createdAt: Date.now(),
      caption,
      style: input.style ?? "original",
      shots: input.shots,
      width: input.width,
      height: input.height,
      bytes: input.blob.size,
      contentHash,
      thumb: input.thumb,
    };
    t.objectStore("photos").add(photo);
    t.objectStore("files").add({ id: photo.id, blob: input.blob });
    t.objectStore("albums").put({ ...album, updatedAt: Date.now() });
    return { photo, duplicate: false };
  }).catch(friendly);
  if (!result.duplicate) {
    changed();
    void requestPersistence();
  }
  return result;
}

export async function getPhotoBlob(id: string): Promise<Blob | null> {
  return tx(["files"], "readonly", async (t) => {
    const rec = await reqToPromise(t.objectStore("files").get(id) as IDBRequest<{ id: string; blob: Blob } | undefined>);
    return rec?.blob ?? null;
  });
}

async function updatePhoto(id: string, patch: (p: Photo, t: IDBTransaction) => Promise<Photo> | Photo) {
  await tx(["albums", "photos"], "readwrite", async (t) => {
    const store = t.objectStore("photos");
    const p = await reqToPromise(store.get(id) as IDBRequest<Photo | undefined>);
    if (!p) throw new AlbumError("That photo no longer exists.");
    store.put(await patch(p, t));
  }).catch(friendly);
  changed();
}

export async function setCaption(id: string, caption: string) {
  const clean = cleanCaption(caption);
  await updatePhoto(id, (p) => ({ ...p, caption: clean }));
}

/** Moves a photo to another album. If it was the old album's cover, that album falls back to its newest photo. */
export const movePhoto = (id: string, albumId: string) =>
  updatePhoto(id, async (p, t) => {
    if (p.albumId === albumId) return p;
    const albums = t.objectStore("albums");
    const target = await reqToPromise(albums.get(albumId) as IDBRequest<Album | undefined>);
    if (!target) throw new AlbumError("That album no longer exists.");
    const from = await reqToPromise(albums.get(p.albumId) as IDBRequest<Album | undefined>);
    if (from?.coverPhotoId === p.id) albums.put({ ...from, coverPhotoId: null, updatedAt: Date.now() });
    albums.put({ ...target, updatedAt: Date.now() });
    return { ...p, albumId };
  });

export async function deletePhoto(id: string) {
  await tx(["albums", "photos", "files"], "readwrite", async (t) => {
    const p = await reqToPromise(t.objectStore("photos").get(id) as IDBRequest<Photo | undefined>);
    if (!p) return;
    t.objectStore("photos").delete(id);
    t.objectStore("files").delete(id);
    const album = await reqToPromise(t.objectStore("albums").get(p.albumId) as IDBRequest<Album | undefined>);
    if (album?.coverPhotoId === id) t.objectStore("albums").put({ ...album, coverPhotoId: null, updatedAt: Date.now() });
  }).catch(friendly);
  changed();
}
