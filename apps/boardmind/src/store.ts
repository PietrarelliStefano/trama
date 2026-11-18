/** The app's archive: this browser for now; Supabase when accounts exist (§9). */
import { browserStore, type BoardStore } from "@mind/board-store";

export const store: BoardStore = browserStore();
