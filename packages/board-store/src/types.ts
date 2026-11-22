/** The storage contract shared by the local archive and (later) Supabase. */
import type { BoardDoc } from "@trama/board-core";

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
  /** The organisation it is shared with (its library), or null when it is only the author's. */
  orgId: string | null;
}

/** A board of the organisation's library: anyone of its staff can view and copy it, only the author changes it. */
export interface OrgBoard {
  id: string;
  title: string;
  updatedAt: string;
  thumbnail: string;
  phases: number;
  /** True for the signed-in user's own boards. */
  mine: boolean;
  /** Who made it, as the organisation knows them (may be empty). */
  author: string;
}

/** What a shared link shows (§9.1): the title and the board, nothing else. */
export interface SharedBoard {
  title: string;
  doc: BoardDoc;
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
  /** Creates (or keeps) the read-only link of a board; returns its slug. */
  shareBoard(id: string): Promise<string>;
  /** The board becomes private again: the old link stops working at once. */
  unshareBoard(id: string): Promise<void>;
  /** The slug of the board's link, or null when it is private. */
  shareOf(id: string): Promise<string | null>;
  /** The board behind a link, also without an account; null for unknown or revoked links. */
  getShared(slug: string): Promise<SharedBoard | null>;
  /** The organisation's library (only in the account): the boards its staff shared. */
  listOrgBoards?(orgId: string): Promise<OrgBoard[]>;
  /** A board of the library, to view or copy; null when not visible. */
  getOrgBoard?(id: string): Promise<BoardDoc | null>;
  /** The author puts an own board in the organisation's library (null takes it out). */
  setBoardOrg?(id: string, orgId: string | null): Promise<void>;
}
