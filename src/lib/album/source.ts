import * as local from "./albumStore";
import type { Album, AlbumSummary, Photo } from "./albumStore";
import * as cloud from "../cloud/cloudStore";

/** Where an album lives: in this browser, or in the signed-in account. */
export type Where = "device" | "account";

/** The same album actions, whichever place the albums live in. The album screens only talk to this. */
export interface AlbumSource {
  where: Where;
  listAlbums(): Promise<AlbumSummary[]>;
  listPhotos(albumId: string): Promise<Photo[]>;
  createAlbum(name: string): Promise<Album>;
  renameAlbum(id: string, name: string): Promise<void>;
  deleteAlbum(id: string, opts: { deletePhotos: boolean }): Promise<void>;
  setCover(albumId: string, photoId: string): Promise<void>;
  setCaption(id: string, caption: string): Promise<void>;
  movePhoto(id: string, albumId: string): Promise<void>;
  deletePhoto(id: string): Promise<void>;
  getPhotoBlob(id: string): Promise<Blob | null>;
  subscribe(fn: () => void): () => void;
}

export const deviceSource: AlbumSource = {
  where: "device",
  listAlbums: local.listAlbums,
  listPhotos: local.listPhotos,
  createAlbum: local.createAlbum,
  renameAlbum: local.renameAlbum,
  deleteAlbum: local.deleteAlbum,
  setCover: local.setCover,
  setCaption: local.setCaption,
  movePhoto: local.movePhoto,
  deletePhoto: local.deletePhoto,
  getPhotoBlob: local.getPhotoBlob,
  subscribe: local.subscribeAlbums,
};

export const accountSource: AlbumSource = {
  where: "account",
  listAlbums: cloud.listCloudAlbums,
  listPhotos: cloud.listCloudPhotos,
  createAlbum: cloud.createCloudAlbum,
  renameAlbum: cloud.renameCloudAlbum,
  deleteAlbum: cloud.deleteCloudAlbum,
  setCover: cloud.setCloudCover,
  setCaption: cloud.setCloudCaption,
  movePhoto: cloud.moveCloudPhoto,
  deletePhoto: cloud.deleteCloudPhoto,
  getPhotoBlob: cloud.getCloudPhotoBlob,
  subscribe: cloud.subscribeCloud,
};

export const sourceFor = (where: Where) => (where === "account" ? accountSource : deviceSource);
