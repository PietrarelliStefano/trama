/** The storage contract shared by the local archive and (later) Supabase. */
import type { BoardDoc } from "@mind/board-core";

export interface BoardSummary {
  id: string;
  title: string;
  folderId: string | null;
  /** ISO 8601. */
  updatedAt: string;
  createdAt: string;
  /** SVG of the first phase, for lists (§9.1 `thumb_path` in the cloud). */
  thumbnail: string;
  phases: number;
}

export interface Folder {
  id: string;
  name: string;
}

export interface BoardStore {
  /** Where boards live: only on this device, or in the account. */
  readonly kind: "local" | "cloud";
  /** Most recently changed first. */
  listBoards(): Promise<BoardSummary[]>;
  listFolders(): Promise<Folder[]>;
  /** The document, validated and migrated to the current format; null if missing. */
  getBoard(id: string): Promise<BoardDoc | null>;
  /** Stores a new board; its id becomes the document's id. */
  createBoard(doc: BoardDoc, folderId?: string | null): Promise<BoardSummary>;
  /** Saves changes; the document must be valid. */
  saveBoard(doc: BoardDoc): Promise<BoardSummary>;
  duplicateBoard(id: string): Promise<BoardSummary>;
  moveBoard(id: string, folderId: string | null): Promise<BoardSummary>;
  deleteBoard(id: string): Promise<void>;
  createFolder(name: string): Promise<Folder>;
  renameFolder(id: string, name: string): Promise<Folder>;
  /** Boards inside stay, outside any folder. */
  deleteFolder(id: string): Promise<void>;
}
