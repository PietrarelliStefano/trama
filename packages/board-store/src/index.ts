/** BoardMind storage: one contract, a local archive now, Supabase when accounts exist (§9). */
export type { BoardStore, BoardSummary, Folder, OrgBoard, SharedBoard } from "./types";
export { browserStore, LocalBoardStore, memoryStore, thumbnailOf } from "./local";
export type { LocalStoreOptions } from "./local";
export { IndexedDbBackend, MemoryBackend } from "./backend";
export type { Collection, KeyValueBackend } from "./backend";
export { copyArchive, SupabaseBoardStore } from "./supabase";
export type { SupabaseStoreOptions } from "./supabase";
export {
  decodePhoto,
  IndexedDbPhotoStore,
  MemoryPhotoStore,
  PHOTO_BUCKET,
  PHOTO_MAX_BYTES,
  PHOTO_SIDE,
  preparePhoto,
  SupabasePhotoStore,
} from "./photos";
export type { PhotoStore } from "./photos";
