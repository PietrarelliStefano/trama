/**
 * The archive on this device (before accounts exist, and offline later). Documents are validated
 * and migrated on read and write with board-core, like the cloud store will do.
 */
import { assertBoard, migrate, serializeBoard, stillScene, touch, type BoardDoc } from "@mind/board-core";
import { renderSvg } from "@mind/board-render";
import { IndexedDbBackend, MemoryBackend, type KeyValueBackend } from "./backend";
import { it } from "./it";
import type { BoardStore, BoardSummary, Folder } from "./types";

interface BoardRecord {
  summary: BoardSummary;
  /** Serialized BoardDoc (JSON), so the stored shape is the format itself. */
  doc: string;
}

export interface LocalStoreOptions {
  /** Current time, ISO 8601 (tests). */
  now?: () => string;
  /** New ids (tests). */
  newId?: () => string;
}

const defaultId = () => globalThis.crypto.randomUUID();

export function thumbnailOf(doc: BoardDoc): string {
  return renderSvg(stillScene(doc, 0), { label: doc.title });
}

export class LocalBoardStore implements BoardStore {
  readonly kind = "local" as const;
  private readonly now: () => string;
  private readonly newId: () => string;

  constructor(
    private readonly backend: KeyValueBackend,
    options: LocalStoreOptions = {},
  ) {
    this.now = options.now ?? (() => new Date().toISOString());
    this.newId = options.newId ?? defaultId;
  }

  private async record(id: string): Promise<BoardRecord> {
    const r = await this.backend.get<BoardRecord>("boards", id);
    if (!r) throw new Error(it.errors.notFound);
    return r;
  }

  private summarize(doc: BoardDoc, folderId: string | null, createdAt: string): BoardSummary {
    return {
      id: doc.id,
      title: doc.title,
      folderId,
      updatedAt: doc.meta.updatedAt,
      createdAt,
      thumbnail: thumbnailOf(doc),
      phases: doc.phases.length,
    };
  }

  private async write(doc: BoardDoc, folderId: string | null, createdAt: string): Promise<BoardSummary> {
    const valid = assertBoard(touch(doc, this.now()));
    const summary = this.summarize(valid, folderId, createdAt);
    await this.backend.put<BoardRecord>("boards", valid.id, { summary, doc: serializeBoard(valid) });
    return summary;
  }

  private async checkFolder(folderId: string | null | undefined): Promise<string | null> {
    if (!folderId) return null;
    if (!(await this.backend.get<Folder>("folders", folderId))) throw new Error(it.errors.folderNotFound);
    return folderId;
  }

  async listBoards(): Promise<BoardSummary[]> {
    const all = await this.backend.getAll<BoardRecord>("boards");
    return all.map((r) => r.summary).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  }

  async listFolders(): Promise<Folder[]> {
    const all = await this.backend.getAll<Folder>("folders");
    return all.sort((a, b) => a.name.localeCompare(b.name, "it"));
  }

  async getBoard(id: string): Promise<BoardDoc | null> {
    const r = await this.backend.get<BoardRecord>("boards", id);
    return r ? migrate(JSON.parse(r.doc)) : null;
  }

  async createBoard(doc: BoardDoc, folderId?: string | null): Promise<BoardSummary> {
    const folder = await this.checkFolder(folderId);
    const now = this.now();
    const fresh: BoardDoc = { ...doc, id: this.newId(), meta: { ...doc.meta, createdAt: now } };
    return this.write(fresh, folder, now);
  }

  async saveBoard(doc: BoardDoc): Promise<BoardSummary> {
    const r = await this.record(doc.id);
    return this.write(doc, r.summary.folderId, r.summary.createdAt);
  }

  async duplicateBoard(id: string): Promise<BoardSummary> {
    const r = await this.record(id);
    const doc = migrate(JSON.parse(r.doc));
    return this.createBoard({ ...doc, title: it.copyOf(doc.title) }, r.summary.folderId);
  }

  async moveBoard(id: string, folderId: string | null): Promise<BoardSummary> {
    const r = await this.record(id);
    const folder = await this.checkFolder(folderId);
    const summary = { ...r.summary, folderId: folder };
    await this.backend.put<BoardRecord>("boards", id, { ...r, summary });
    return summary;
  }

  async deleteBoard(id: string): Promise<void> {
    await this.backend.delete("boards", id);
  }

  private static name(name: string): string {
    const n = name.trim();
    if (!n || n.length > 80) throw new Error(it.errors.folderName);
    return n;
  }

  async createFolder(name: string): Promise<Folder> {
    const folder = { id: this.newId(), name: LocalBoardStore.name(name) };
    await this.backend.put("folders", folder.id, folder);
    return folder;
  }

  async renameFolder(id: string, name: string): Promise<Folder> {
    if (!(await this.backend.get<Folder>("folders", id))) throw new Error(it.errors.folderNotFound);
    const folder = { id, name: LocalBoardStore.name(name) };
    await this.backend.put("folders", id, folder);
    return folder;
  }

  async deleteFolder(id: string): Promise<void> {
    for (const r of await this.backend.getAll<BoardRecord>("boards")) {
      if (r.summary.folderId === id)
        await this.backend.put<BoardRecord>("boards", r.summary.id, {
          ...r,
          summary: { ...r.summary, folderId: null },
        });
    }
    await this.backend.delete("folders", id);
  }
}

/** The archive of this browser (IndexedDB). */
export const browserStore = (options?: LocalStoreOptions) => new LocalBoardStore(new IndexedDbBackend(), options);

/** An archive in memory (tests, previews). */
export const memoryStore = (options?: LocalStoreOptions) => new LocalBoardStore(new MemoryBackend(), options);
