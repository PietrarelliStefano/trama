/**
 * Player photos on the boards (docs/STATO.md, corsia 2, 03/12/2026). Off until Stefano decides (photos of minors):
 * the editor shows no «Foto» section unless the build sets `VITE_BOARD_PHOTOS=1`. With an account the photos go to
 * the private bucket (only the owner reads them), without one they stay on the device. Never on public links.
 */
import type { EditorPhotos } from "@trama/board-editor";
import {
  decodePhoto,
  IndexedDbPhotoStore,
  preparePhoto,
  SupabasePhotoStore,
  type PhotoStore,
} from "@trama/board-store";
import { supabase } from "../../store";

export const photosEnabled = (): boolean => import.meta.env.VITE_BOARD_PHOTOS === "1";

let local: PhotoStore | null = null;

/** The editor's photo host for the current session, or null while the feature is off. */
export function editorPhotos(signedIn: boolean): EditorPhotos | null {
  if (!photosEnabled()) return null;
  const store: PhotoStore =
    supabase && signedIn ? new SupabasePhotoStore(supabase) : (local ??= new IndexedDbPhotoStore());
  return {
    add: async (file) => store.put(await preparePhoto(file)),
    load: async (asset) => {
      const blob = await store.get(asset).catch(() => null);
      return blob ? decodePhoto(blob) : null;
    },
  };
}

/** Before deleting the account: Storage files cannot be removed from SQL. Best effort, never blocks the deletion. */
export async function removeAllPhotos(): Promise<void> {
  if (supabase) await new SupabasePhotoStore(supabase).removeAll().catch(() => undefined);
}
