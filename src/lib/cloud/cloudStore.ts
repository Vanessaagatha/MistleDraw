import type { SupabaseClient } from "@supabase/supabase-js";
import { AlbumError, cleanCaption, cleanName, DEFAULT_ALBUM_NAME, type Album, type AlbumSummary, type Photo, type PhotoStyle } from "../album/albumStore";
import { getSupabase } from "../auth/client";

/**
 * Albums in the signed-in account (Supabase). Plain TypeScript, no React.
 * The database decides who owns what (owner = the signed-in account, Row Level Security on
 * every table and on the private `photos` bucket); this file never sends an owner id.
 * Files live at `<owner>/<photo id>.jpg`, a path the database derives itself.
 * Uploads only ever happen from an explicit "Back up" press.
 */

export const CLOUD_PHOTO_LIMIT = 100;
const BUCKET = "photos";

// ---------------------------------------------------------------- change events (this tab)

type Listener = () => void;
const listeners = new Set<Listener>();
export function subscribeCloud(fn: Listener) {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}
function changed() {
  listeners.forEach((l) => l());
}

// ---------------------------------------------------------------- errors

interface DbError {
  code?: string;
  message?: string;
  statusCode?: string | number;
  status?: number;
  name?: string;
}

/** Turns database and storage errors into short, human messages. */
export function cloudError(err: unknown, fallback = "Couldn't reach your account. Check your connection and try again."): AlbumError {
  if (err instanceof AlbumError) return err;
  const e = (err ?? {}) as DbError;
  const msg = String(e.message ?? "");
  if (msg.includes("photo_limit_reached"))
    return new AlbumError(`Your account can keep up to ${CLOUD_PHOTO_LIMIT} photos. Delete some from “In my account” to back up more.`);
  if (e.code === "PGRST205" || e.code === "42P01" || msg.includes("schema cache"))
    return new AlbumError("Backups aren't set up on the server yet. Your photos are still safe on this device.");
  if (e.code === "42501" && msg.includes("default album")) return new AlbumError(`“${DEFAULT_ALBUM_NAME}” can't be deleted.`);
  if (e.code === "P0002") return new AlbumError("That album no longer exists.");
  if (e.code === "23514" && msg.includes("cover")) return new AlbumError("The cover must be a photo in this album.");
  if (e.name === "TypeError" || /failed to fetch|networkerror|load failed/i.test(msg)) return new AlbumError(fallback);
  if (String(e.statusCode ?? e.status) === "401" || e.code === "PGRST301" || /jwt/i.test(msg)) return new AlbumError("Your sign-in has expired. Sign in again, then retry.");
  return new AlbumError(fallback);
}

async function client(): Promise<{ sb: SupabaseClient; userId: string }> {
  const sb = await getSupabase();
  const { data } = await sb.auth.getSession();
  const userId = data.session?.user.id;
  if (!userId) throw new AlbumError("Sign in to use albums in your account.");
  return { sb, userId };
}

// ---------------------------------------------------------------- rows → app shapes

interface AlbumRow {
  id: string;
  name: string;
  is_default: boolean;
  cover_photo_id: string | null;
  created_at: string;
  updated_at: string;
}

interface PhotoRow {
  id: string;
  album_id: string;
  storage_path: string;
  content_hash: string;
  caption: string;
  style: PhotoStyle;
  shots: number;
  width: number;
  height: number;
  bytes: number;
  thumb: string;
  taken_at: string;
}

const ALBUM_COLS = "id,name,is_default,cover_photo_id,created_at,updated_at";
const PHOTO_COLS = "id,album_id,storage_path,content_hash,caption,style,shots,width,height,bytes,thumb,taken_at";

const toAlbum = (r: AlbumRow): Album => ({
  id: r.id,
  name: r.name,
  isDefault: r.is_default,
  coverPhotoId: r.cover_photo_id,
  createdAt: Date.parse(r.created_at),
  updatedAt: Date.parse(r.updated_at),
});

const toPhoto = (r: PhotoRow): Photo => ({
  id: r.id,
  albumId: r.album_id,
  createdAt: Date.parse(r.taken_at),
  caption: r.caption,
  style: r.style,
  shots: r.shots,
  width: r.width,
  height: r.height,
  bytes: r.bytes,
  contentHash: r.content_hash,
  thumb: r.thumb,
});

// ---------------------------------------------------------------- albums

const defaultChecked = new Set<string>();

/** The account's default album, created on first use (by the database, so there's only ever one). */
async function ensureDefault(sb: SupabaseClient, userId: string): Promise<Album> {
  const { data, error } = await sb.rpc("ensure_default_album");
  if (error) throw cloudError(error);
  defaultChecked.add(userId);
  return toAlbum(data as AlbumRow);
}

export async function listCloudAlbums(): Promise<AlbumSummary[]> {
  const { sb, userId } = await client();
  if (!defaultChecked.has(userId)) await ensureDefault(sb, userId);
  const [albums, photos] = await Promise.all([
    sb.from("albums").select(ALBUM_COLS),
    sb.from("photos").select("id,album_id,taken_at").eq("file_ready", true),
  ]);
  if (albums.error) throw cloudError(albums.error);
  if (photos.error) throw cloudError(photos.error);
  const rows = photos.data as { id: string; album_id: string; taken_at: string }[];
  const byAlbum = new Map<string, typeof rows>();
  for (const p of rows) byAlbum.set(p.album_id, [...(byAlbum.get(p.album_id) ?? []), p]);

  const list = (albums.data as AlbumRow[]).map(toAlbum).map((a) => {
    const own = (byAlbum.get(a.id) ?? []).sort((x, y) => Date.parse(y.taken_at) - Date.parse(x.taken_at));
    const cover = own.find((p) => p.id === a.coverPhotoId) ?? own[0] ?? null;
    return { album: a, count: own.length, coverId: cover?.id ?? null };
  });
  // Only the cover thumbnails, not every photo's.
  const coverIds = list.map((x) => x.coverId).filter((id): id is string => !!id);
  const thumbs = new Map<string, string>();
  if (coverIds.length) {
    const { data, error } = await sb.from("photos").select("id,thumb").in("id", coverIds);
    if (error) throw cloudError(error);
    for (const r of data as { id: string; thumb: string }[]) thumbs.set(r.id, r.thumb);
  }
  return list
    .map(({ album, count, coverId }) => ({ ...album, count, coverThumb: coverId ? (thumbs.get(coverId) ?? null) : null }))
    .sort((a, b) => Number(b.isDefault) - Number(a.isDefault) || b.updatedAt - a.updatedAt);
}

export async function createCloudAlbum(name: string): Promise<Album> {
  const clean = cleanName(name);
  const { sb } = await client();
  const { data, error } = await sb.from("albums").insert({ name: clean }).select(ALBUM_COLS);
  if (error || !data?.[0]) throw cloudError(error, "Couldn't create the album in your account. Try again.");
  changed();
  return toAlbum(data[0] as AlbumRow);
}

async function updateAlbumRow(id: string, patch: Record<string, unknown>) {
  const { sb } = await client();
  const { data, error } = await sb.from("albums").update(patch).eq("id", id).select("id");
  if (error) throw cloudError(error, "Couldn't save that change. Try again.");
  if (!data?.length) throw new AlbumError("That album no longer exists.");
  changed();
}

export async function renameCloudAlbum(id: string, name: string) {
  await updateAlbumRow(id, { name: cleanName(name) });
}

export const setCloudCover = (albumId: string, photoId: string) => updateAlbumRow(albumId, { cover_photo_id: photoId });

/** Deletes an album in the account: its photos move to the default album, or are deleted with their files. */
export async function deleteCloudAlbum(id: string, { deletePhotos = false } = {}) {
  const { sb } = await client();
  const { data, error } = await sb.rpc("delete_album", { p_album: id, p_delete_photos: deletePhotos });
  if (error) throw cloudError(error, "Couldn't delete the album. Try again.");
  changed();
  await removeFiles(sb, (data as string[] | null) ?? []);
}

// ---------------------------------------------------------------- photos

export async function listCloudPhotos(albumId: string): Promise<Photo[]> {
  const { sb } = await client();
  const { data, error } = await sb.from("photos").select(PHOTO_COLS).eq("album_id", albumId).eq("file_ready", true).order("taken_at", { ascending: false });
  if (error) throw cloudError(error);
  return (data as PhotoRow[]).map(toPhoto);
}

/** Content hashes of every photo backed up in the account: how the device view knows what's already safe. */
export async function cloudHashes(): Promise<Set<string>> {
  const { sb } = await client();
  const { data, error } = await sb.from("photos").select("content_hash").eq("file_ready", true);
  if (error) throw cloudError(error);
  return new Set((data as { content_hash: string }[]).map((r) => r.content_hash));
}

export async function setCloudCaption(id: string, caption: string) {
  const clean = cleanCaption(caption);
  const { sb } = await client();
  const { data, error } = await sb.from("photos").update({ caption: clean }).eq("id", id).select("id");
  if (error) throw cloudError(error, "Couldn't save the caption. Try again.");
  if (!data?.length) throw new AlbumError("That photo no longer exists.");
  changed();
}

export async function moveCloudPhoto(id: string, albumId: string) {
  const { sb } = await client();
  const { data, error } = await sb.from("photos").update({ album_id: albumId }).eq("id", id).select("id");
  if (error) throw cloudError(error, "Couldn't move the photo. Try again.");
  if (!data?.length) throw new AlbumError("That photo no longer exists.");
  changed();
}

/** Deletes the row first (so it disappears everywhere at once), then its file. */
export async function deleteCloudPhoto(id: string) {
  const { sb } = await client();
  const { data, error } = await sb.from("photos").delete().eq("id", id).select("storage_path");
  if (error) throw cloudError(error, "Couldn't delete the photo. Try again.");
  changed();
  await removeFiles(sb, (data as { storage_path: string }[]).map((r) => r.storage_path));
}

async function removeFiles(sb: SupabaseClient, paths: string[]) {
  if (!paths.length) return;
  // Best effort: a leftover file is invisible (no row points to it) and only you can read it.
  await sb.storage.from(BUCKET).remove(paths);
}

/** The full-size file, read with your own sign-in (the bucket is private). */
export async function getCloudPhotoBlob(id: string): Promise<Blob | null> {
  const { sb } = await client();
  const { data: rows, error } = await sb.from("photos").select("storage_path").eq("id", id);
  if (error) throw cloudError(error);
  const path = (rows as { storage_path: string }[])[0]?.storage_path;
  if (!path) return null;
  const { data, error: dlError } = await sb.storage.from(BUCKET).download(path);
  if (dlError) throw cloudError(dlError, "Couldn't load the full photo. Try again.");
  return data.type === "image/jpeg" ? data : new Blob([data], { type: "image/jpeg" });
}

// ---------------------------------------------------------------- backup (device → account)

export interface BackupItem {
  blob: Blob;
  contentHash: string;
  thumb: string;
  width: number;
  height: number;
  shots: number;
  caption: string;
  /** When the photo was taken (defaults to now). */
  createdAt?: number;
  style?: PhotoStyle;
}

/**
 * The account album a device album backs up into: the default goes to the default,
 * others to the account album with the same name (created if missing).
 */
export async function cloudAlbumFor(local: Pick<Album, "name" | "isDefault">): Promise<Album> {
  const { sb, userId } = await client();
  if (local.isDefault) return ensureDefault(sb, userId);
  const { data, error } = await sb.from("albums").select(ALBUM_COLS).eq("name", local.name).eq("is_default", false);
  if (error) throw cloudError(error);
  const found = (data as AlbumRow[])[0];
  return found ? toAlbum(found) : createCloudAlbum(local.name);
}

/**
 * Uploads one photo into an account album. Safe to repeat: the same image is never stored twice,
 * and an upload that stopped half-way is finished. The device copy is never touched.
 */
export async function backupPhoto(item: BackupItem, cloudAlbumId: string): Promise<"uploaded" | "already"> {
  if (item.blob.type !== "image/jpeg") throw new AlbumError("Only JPEG strips can be backed up.");
  const { sb } = await client();

  const findExisting = async () => {
    const { data, error } = await sb.from("photos").select("id,storage_path,file_ready").eq("content_hash", item.contentHash);
    if (error) throw cloudError(error);
    return (data as { id: string; storage_path: string; file_ready: boolean }[])[0] ?? null;
  };

  let row = await findExisting();
  if (row?.file_ready) return "already";
  if (!row) {
    const { data, error } = await sb
      .from("photos")
      .insert({
        album_id: cloudAlbumId,
        content_hash: item.contentHash,
        caption: cleanCaption(item.caption),
        style: item.style ?? "original",
        shots: item.shots,
        width: item.width,
        height: item.height,
        bytes: item.blob.size,
        thumb: item.thumb,
        taken_at: new Date(item.createdAt ?? Date.now()).toISOString(),
      })
      .select("id,storage_path,file_ready");
    if (error?.code === "23505") {
      row = await findExisting(); // another tab got there first
      if (row?.file_ready) return "already";
    } else if (error) throw cloudError(error, "Couldn't back up the photo. Try again.");
    else row = (data as NonNullable<typeof row>[])[0];
  }
  if (!row) throw new AlbumError("Couldn't back up the photo. Try again.");

  const { error: upError } = await sb.storage
    .from(BUCKET)
    .upload(row.storage_path, await item.blob.arrayBuffer(), { contentType: "image/jpeg", upsert: false, cacheControl: "3600" });
  // "Already exists" means an earlier try uploaded the file but stopped before confirming.
  if (upError && !/exists|duplicate/i.test(`${(upError as DbError).statusCode ?? ""} ${upError.message}`) && String((upError as DbError).statusCode) !== "409")
    throw cloudError(upError, "The upload didn't finish. Your photo is still on this device; try again.");

  // The database checks the file is really there before showing the photo.
  const { data: ok, error: markError } = await sb.rpc("mark_photo_uploaded", { p_photo: row.id });
  if (markError || ok !== true) throw cloudError(markError, "The upload didn't finish. Your photo is still on this device; try again.");
  changed();
  return "uploaded";
}
