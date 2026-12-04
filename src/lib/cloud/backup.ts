import { AlbumError, getPhotoBlob, type Album, type Photo } from "../album/albumStore";
import { backupPhoto, cloudAlbumFor, CLOUD_PHOTO_LIMIT, cloudError } from "./cloudStore";

export interface BackupResult {
  uploaded: number;
  already: number;
  failed: { photoId: string; message: string }[];
  /** The account album the photos went to. */
  cloudAlbum: Album | null;
}

/**
 * Backs up photos from a device album to the matching album in the account, one by one.
 * Only runs when the person presses "Back up". Device copies are never changed or deleted.
 * Failures are collected (not thrown) so a retry can pick up just those.
 */
export async function backupDevicePhotos(
  album: Pick<Album, "name" | "isDefault">,
  photos: Photo[],
  onProgress?: (done: number, total: number) => void,
): Promise<BackupResult> {
  const result: BackupResult = { uploaded: 0, already: 0, failed: [], cloudAlbum: null };
  try {
    result.cloudAlbum = await cloudAlbumFor(album);
  } catch (err) {
    const message = cloudError(err).message;
    result.failed = photos.map((p) => ({ photoId: p.id, message }));
    return result;
  }
  let stop: string | null = null;
  for (const [i, p] of photos.entries()) {
    onProgress?.(i, photos.length);
    if (stop) {
      result.failed.push({ photoId: p.id, message: stop });
      continue;
    }
    try {
      const blob = await getPhotoBlob(p.id);
      if (!blob) throw new AlbumError("This photo's file is missing on this device.");
      const outcome = await backupPhoto({ ...p, blob }, result.cloudAlbum.id);
      if (outcome === "uploaded") result.uploaded++;
      else result.already++;
    } catch (err) {
      const message = cloudError(err).message;
      result.failed.push({ photoId: p.id, message });
      // The account is full: the rest would fail the same way.
      if (message.includes(`${CLOUD_PHOTO_LIMIT} photos`)) stop = message;
    }
  }
  onProgress?.(photos.length, photos.length);
  return result;
}
