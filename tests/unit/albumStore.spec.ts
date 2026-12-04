import "fake-indexeddb/auto";
import { expect, test } from "@playwright/test";
import {
  AlbumError,
  createAlbum,
  DEFAULT_ALBUM_NAME,
  deleteAlbum,
  deletePhoto,
  ensureDefaultAlbum,
  getPhotoBlob,
  listAlbums,
  listPhotos,
  movePhoto,
  recentPhotos,
  renameAlbum,
  savePhoto,
  setCaption,
  setCover,
  subscribeAlbums,
} from "../../src/lib/album/albumStore";

// Runs in Node (no browser): the album store on an in-memory IndexedDB. One shared database, so tests run in order.
test.describe.configure({ mode: "serial" });

const jpeg = (seed: number) => new Blob([new Uint8Array([0xff, 0xd8, seed, seed + 1, 0xff, 0xd9])], { type: "image/jpeg" });
const strip = (seed: number, albumId: string) => ({ blob: jpeg(seed), thumb: `data:image/jpeg;base64,${seed}`, width: 900, height: 2134, shots: 3, albumId });

test("one default album, created once, can't be deleted", async () => {
  const [a, b] = await Promise.all([ensureDefaultAlbum(), ensureDefaultAlbum()]);
  expect(a.name).toBe(DEFAULT_ALBUM_NAME);
  expect((await listAlbums()).filter((x) => x.isDefault)).toHaveLength(1);
  expect(b.id).toBe((await ensureDefaultAlbum()).id);
  await expect(deleteAlbum(a.id)).rejects.toThrow(AlbumError);
});

test("names and captions are validated", async () => {
  await expect(createAlbum("   ")).rejects.toThrow("Give the album a name.");
  await expect(createAlbum("x".repeat(61))).rejects.toThrow("up to 60");
  expect((await createAlbum("  Ski   trip ")).name).toBe("Ski trip");
  const def = await ensureDefaultAlbum();
  const { photo } = await savePhoto(strip(1, def.id));
  await expect(setCaption(photo.id, "y".repeat(201))).rejects.toThrow("up to 200");
  await setCaption(photo.id, "  first   snow ");
  expect((await listPhotos(def.id))[0].caption).toBe("first snow");
});

test("the same image is never stored twice; non-JPEGs are refused", async () => {
  const def = await ensureDefaultAlbum();
  const first = await savePhoto(strip(7, def.id));
  const again = await savePhoto(strip(7, def.id));
  expect(first.duplicate).toBe(false);
  expect(again.duplicate).toBe(true);
  expect(again.photo.id).toBe(first.photo.id);
  expect((await listPhotos(def.id)).filter((p) => p.contentHash === first.photo.contentHash)).toHaveLength(1);
  await expect(savePhoto({ ...strip(8, def.id), blob: new Blob(["x"], { type: "image/png" }) })).rejects.toThrow("Only JPEG");
  const blob = await getPhotoBlob(first.photo.id);
  expect(blob?.size).toBe(6);
});

test("cover, move, and cover fallback when the cover leaves", async () => {
  const def = await ensureDefaultAlbum();
  const trip = await createAlbum("Trip");
  const { photo } = await savePhoto(strip(20, trip.id));
  await savePhoto(strip(21, trip.id));
  await setCover(trip.id, photo.id);
  expect((await listAlbums()).find((a) => a.id === trip.id)?.coverThumb).toBe(photo.thumb);
  await movePhoto(photo.id, def.id);
  const after = (await listAlbums()).find((a) => a.id === trip.id)!;
  expect(after.coverPhotoId).toBeNull();
  expect(after.count).toBe(1);
  expect(after.coverThumb).toBe("data:image/jpeg;base64,21"); // falls back to the newest photo
  await expect(movePhoto(photo.id, "missing")).rejects.toThrow("no longer exists");
});

test("deleting an album moves its photos, or deletes them with their files", async () => {
  const def = await ensureDefaultAlbum();
  const keep = await createAlbum("Keep");
  const drop = await createAlbum("Drop");
  const k = await savePhoto(strip(30, keep.id));
  const d = await savePhoto(strip(31, drop.id));
  await deleteAlbum(keep.id);
  expect((await listPhotos(def.id)).some((p) => p.id === k.photo.id)).toBe(true);
  await deleteAlbum(drop.id, { deletePhotos: true });
  expect(await getPhotoBlob(d.photo.id)).toBeNull();
  expect((await listAlbums()).map((a) => a.name)).not.toContain("Drop");
  await expect(renameAlbum(drop.id, "x")).rejects.toThrow("no longer exists");
});

test("delete photo, recent photos, and change notifications", async () => {
  const def = await ensureDefaultAlbum();
  let calls = 0;
  const off = subscribeAlbums(() => calls++);
  const { photo } = await savePhoto(strip(40, def.id));
  expect((await recentPhotos(1))[0].id).toBe(photo.id);
  await deletePhoto(photo.id);
  expect(await getPhotoBlob(photo.id)).toBeNull();
  off();
  expect(calls).toBeGreaterThanOrEqual(2);
});
