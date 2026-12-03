/**
 * Player photos of the boards (docs/BOARDMIND_PROGETTAZIONE.md §4.1 `photo.asset`): small JPEGs stored
 * apart from the document, which keeps only the asset id and the crop. On the device (IndexedDB) without an
 * account, in the private bucket `board-photos` with one (only the owner reads and writes their folder).
 * Never on public links: there the player shows the number (decision of Stefano, 03/12/2026).
 */
import type { SupabaseClient } from "@supabase/supabase-js";
import type { PhotoSource } from "@trama/board-render";
import { it } from "./it";

export interface PhotoStore {
  /** Stores a prepared photo (`preparePhoto`); returns its asset id. */
  put(photo: Blob): Promise<string>;
  /** The photo, or null if it is not there (deleted, or another account's). */
  get(asset: string): Promise<Blob | null>;
  remove(asset: string): Promise<void>;
}

/** Largest side of a stored photo, in pixels: a disc on a 4K frame is ~120 px wide. */
export const PHOTO_SIDE = 320;
/** Biggest file accepted by the bucket (same limit in the migration). */
export const PHOTO_MAX_BYTES = 300 * 1024;
export const PHOTO_BUCKET = "board-photos";

const newAsset = () => `ph-${globalThis.crypto.randomUUID()}`;

/** In memory (tests, previews). */
export class MemoryPhotoStore implements PhotoStore {
  private photos = new Map<string, Blob>();
  async put(photo: Blob): Promise<string> {
    const asset = newAsset();
    this.photos.set(asset, photo);
    return asset;
  }
  async get(asset: string): Promise<Blob | null> {
    return this.photos.get(asset) ?? null;
  }
  async remove(asset: string): Promise<void> {
    this.photos.delete(asset);
  }
}

const promised = <T>(req: IDBRequest<T>): Promise<T> =>
  new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(new Error(it.errors.storage(req.error?.message ?? "IndexedDB")));
  });

/** On the device, in an IndexedDB database of its own (the boards' database keeps its version). */
export class IndexedDbPhotoStore implements PhotoStore {
  private db: Promise<IDBDatabase>;

  constructor(name = "trama-board-photos", factory: IDBFactory = indexedDB) {
    this.db = new Promise((resolve, reject) => {
      const req = factory.open(name, 1);
      req.onupgradeneeded = () => {
        if (!req.result.objectStoreNames.contains("photos")) req.result.createObjectStore("photos");
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(new Error(it.errors.storage(req.error?.message ?? "IndexedDB")));
    });
  }

  private async store(mode: IDBTransactionMode): Promise<IDBObjectStore> {
    return (await this.db).transaction("photos", mode).objectStore("photos");
  }

  async put(photo: Blob): Promise<string> {
    const asset = newAsset();
    // Stored as bytes plus type: some engines cannot keep a Blob in IndexedDB.
    const bytes = await photo.arrayBuffer();
    await promised((await this.store("readwrite")).put({ type: photo.type, bytes }, asset));
    return asset;
  }

  async get(asset: string): Promise<Blob | null> {
    const row = (await promised((await this.store("readonly")).get(asset))) as
      { type: string; bytes: ArrayBuffer } | undefined;
    return row ? new Blob([row.bytes], { type: row.type }) : null;
  }

  async remove(asset: string): Promise<void> {
    await promised((await this.store("readwrite")).delete(asset));
  }
}

/** In the private bucket, under the account's folder: `<user id>/<asset>.jpg`. */
export class SupabasePhotoStore implements PhotoStore {
  constructor(private readonly db: SupabaseClient) {}

  private async path(asset: string): Promise<string> {
    const { data } = await this.db.auth.getSession();
    const uid = data.session?.user.id;
    if (!uid) throw new Error(it.errors.photoSignedOut);
    return `${uid}/${asset}.jpg`;
  }

  async put(photo: Blob): Promise<string> {
    if (photo.size > PHOTO_MAX_BYTES) throw new Error(it.errors.photoTooBig);
    const asset = newAsset();
    const { error } = await this.db.storage
      .from(PHOTO_BUCKET)
      .upload(await this.path(asset), photo, { contentType: "image/jpeg", upsert: false });
    if (error) throw new Error(it.errors.photoUpload(error.message));
    return asset;
  }

  async get(asset: string): Promise<Blob | null> {
    const { data, error } = await this.db.storage.from(PHOTO_BUCKET).download(await this.path(asset));
    return error || !data ? null : data;
  }

  async remove(asset: string): Promise<void> {
    await this.db.storage.from(PHOTO_BUCKET).remove([await this.path(asset)]);
  }

  /** Every photo of the account (before deleting it: Storage files cannot be removed from SQL). */
  async removeAll(): Promise<void> {
    const folder = (await this.path("x")).split("/")[0]!;
    const bucket = this.db.storage.from(PHOTO_BUCKET);
    for (;;) {
      const { data, error } = await bucket.list(folder, { limit: 100 });
      if (error) throw new Error(it.errors.photoUpload(error.message));
      if (!data?.length) return;
      const { error: gone } = await bucket.remove(data.map((f) => `${folder}/${f.name}`));
      if (gone) throw new Error(it.errors.photoUpload(gone.message));
    }
  }
}

/**
 * A picture chosen by the user as a stored photo: the centre square, at most `PHOTO_SIDE` px, JPEG. Browser only.
 * Decoding drops any EXIF metadata (place, camera): only pixels are stored.
 */
export async function preparePhoto(file: Blob): Promise<Blob> {
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file);
  } catch {
    throw new Error(it.errors.photoUnreadable);
  }
  const side = Math.min(bitmap.width, bitmap.height);
  const out = Math.min(PHOTO_SIDE, side);
  const canvas = new OffscreenCanvas(out, out);
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error(it.errors.photoUnreadable);
  ctx.drawImage(bitmap, (bitmap.width - side) / 2, (bitmap.height - side) / 2, side, side, 0, 0, out, out);
  bitmap.close();
  for (const quality of [0.85, 0.7, 0.55]) {
    const blob = await canvas.convertToBlob({ type: "image/jpeg", quality });
    if (blob.size <= PHOTO_MAX_BYTES) return blob;
  }
  throw new Error(it.errors.photoTooBig);
}

/** A stored photo ready to draw: decoded for the canvas, an object URL for the SVG thumbnails. Browser only. */
export async function decodePhoto(blob: Blob): Promise<PhotoSource> {
  const image = await createImageBitmap(blob);
  return { image, width: image.width, height: image.height, href: URL.createObjectURL(blob) };
}
