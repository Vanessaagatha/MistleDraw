/**
 * A tiny promise wrapper around IndexedDB: just what the album needs, no library.
 *
 * Stores (database "mistledraw", version 1):
 *   albums  key: id                              → Album
 *   photos  key: id, indexes albumId, contentHash → Photo (metadata + small preview)
 *   files   key: photo id                        → { id, blob } (the full-size JPEG)
 * Full images live apart from the metadata so listing an album never loads every JPEG.
 */
const DB_NAME = "mistledraw";
const DB_VERSION = 1;

export type StoreName = "albums" | "photos" | "files";

let dbPromise: Promise<IDBDatabase> | null = null;

export class AlbumUnavailableError extends Error {
  constructor(message = "This browser can't save albums (storage is blocked, for example in some private windows).") {
    super(message);
    this.name = "AlbumUnavailableError";
  }
}

export function openDb(): Promise<IDBDatabase> {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise<IDBDatabase>((resolve, reject) => {
    if (typeof indexedDB === "undefined") return reject(new AlbumUnavailableError());
    let req: IDBOpenDBRequest;
    try {
      req = indexedDB.open(DB_NAME, DB_VERSION);
    } catch {
      return reject(new AlbumUnavailableError());
    }
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains("albums")) db.createObjectStore("albums", { keyPath: "id" });
      if (!db.objectStoreNames.contains("photos")) {
        const photos = db.createObjectStore("photos", { keyPath: "id" });
        photos.createIndex("albumId", "albumId");
        photos.createIndex("contentHash", "contentHash");
      }
      if (!db.objectStoreNames.contains("files")) db.createObjectStore("files", { keyPath: "id" });
    };
    req.onsuccess = () => {
      const db = req.result;
      // Another tab upgraded the database: let go so it can continue.
      db.onversionchange = () => {
        db.close();
        dbPromise = null;
      };
      resolve(db);
    };
    req.onerror = () => reject(new AlbumUnavailableError(req.error?.message));
    req.onblocked = () => reject(new AlbumUnavailableError("Close other MistleDraw tabs and try again."));
  }).catch((err) => {
    dbPromise = null;
    throw err;
  });
  return dbPromise;
}

export function reqToPromise<T>(req: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

/**
 * Runs `work` in one transaction and resolves with its result once the transaction has
 * committed (so a write is really on disk before the UI says "saved").
 */
export async function tx<T>(stores: StoreName[], mode: IDBTransactionMode, work: (t: IDBTransaction) => Promise<T> | T): Promise<T> {
  const db = await openDb();
  const t = db.transaction(stores, mode);
  const done = new Promise<void>((resolve, reject) => {
    t.oncomplete = () => resolve();
    t.onerror = () => reject(t.error);
    t.onabort = () => reject(t.error ?? new Error("Transaction aborted"));
  });
  let result: T;
  try {
    result = await work(t);
  } catch (err) {
    done.catch(() => {}); // the abort below rejects `done`; the real error is `err`
    try {
      t.abort();
    } catch {
      /* already finished */
    }
    throw err;
  }
  await done;
  return result;
}

/** True for the "disk is full" family of errors, so the UI can say so plainly. */
export function isQuotaError(err: unknown) {
  return err instanceof DOMException && (err.name === "QuotaExceededError" || err.name === "NS_ERROR_DOM_QUOTA_REACHED");
}
