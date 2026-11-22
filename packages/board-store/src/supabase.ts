/**
 * The archive in the account (§9): Supabase tables `boards` and `board_folders`, protected by RLS
 * (supabase/migrations). Same contract and same behaviour as the local archive: documents are
 * validated before writing and validated + migrated after reading.
 */
import { assertBoard, migrate, touch, type BoardDoc } from "@trama/board-core";
import type { SupabaseClient } from "@supabase/supabase-js";
import { it } from "./it";
import { thumbnailOf } from "./local";
import type { BoardStore, BoardSummary, Folder, OrgBoard, SharedBoard } from "./types";

interface BoardRow {
  id: string;
  title: string;
  doc: unknown;
  folder_id: string | null;
  org_id: string | null;
  updated_at: string;
  created_at: string;
}

interface FolderRow {
  id: string;
  name: string;
}

const COLUMNS = "id, title, doc, folder_id, org_id, updated_at, created_at";

export interface SupabaseStoreOptions {
  /** New ids (tests); board ids are UUIDs (the table's primary key). */
  newId?: () => string;
  now?: () => string;
}

/** Turns database errors into the archive's Italian messages. */
function fail(error: { message: string; code?: string } | null): never {
  const msg = error?.message ?? "";
  if (/cartella inesistente/.test(msg) || error?.code === "23503") throw new Error(it.errors.folderNotFound);
  if (/boards_doc_size/.test(msg)) throw new Error(it.errors.tooLarge);
  throw new Error(it.errors.cloud(msg || "errore sconosciuto"));
}

export class SupabaseBoardStore implements BoardStore {
  readonly kind = "cloud" as const;
  private readonly newId: () => string;
  private readonly now: () => string;

  constructor(
    private readonly db: SupabaseClient,
    options: SupabaseStoreOptions = {},
  ) {
    this.newId = options.newId ?? (() => globalThis.crypto.randomUUID());
    this.now = options.now ?? (() => new Date().toISOString());
  }

  private summarize(row: BoardRow): BoardSummary {
    const doc = migrate(row.doc);
    return {
      id: row.id,
      title: row.title,
      folderId: row.folder_id,
      updatedAt: row.updated_at,
      createdAt: row.created_at,
      thumbnail: thumbnailOf(doc),
      phases: doc.phases.length,
      orgId: row.org_id ?? null,
    };
  }

  async listBoards(): Promise<BoardSummary[]> {
    const { data, error } = await this.db.from("boards").select(COLUMNS).order("updated_at", { ascending: false });
    if (error) fail(error);
    return (data as BoardRow[]).map((r) => this.summarize(r));
  }

  async listFolders(): Promise<Folder[]> {
    const { data, error } = await this.db.from("board_folders").select("id, name");
    if (error) fail(error);
    return (data as FolderRow[]).sort((a, b) => a.name.localeCompare(b.name, "it"));
  }

  async getBoard(id: string): Promise<BoardDoc | null> {
    const { data, error } = await this.db.from("boards").select("doc").eq("id", id).maybeSingle();
    if (error) fail(error);
    return data ? migrate((data as { doc: unknown }).doc) : null;
  }

  async createBoard(doc: BoardDoc, folderId?: string | null): Promise<BoardSummary> {
    const id = this.newId();
    const now = this.now();
    const valid = assertBoard(touch({ ...doc, id, meta: { ...doc.meta, createdAt: now } }, now));
    const { data, error } = await this.db
      .from("boards")
      .insert({ id, title: valid.title, doc: valid, schema: valid.schema, folder_id: folderId ?? null })
      .select(COLUMNS)
      .single();
    if (error) fail(error);
    return this.summarize(data as BoardRow);
  }

  async saveBoard(doc: BoardDoc): Promise<BoardSummary> {
    const valid = assertBoard(touch(doc, this.now()));
    const { data, error } = await this.db
      .from("boards")
      .update({ title: valid.title, doc: valid, schema: valid.schema })
      .eq("id", valid.id)
      .select(COLUMNS)
      .maybeSingle();
    if (error) fail(error);
    if (!data) throw new Error(it.errors.notFound);
    return this.summarize(data as BoardRow);
  }

  async duplicateBoard(id: string): Promise<BoardSummary> {
    const { data, error } = await this.db.from("boards").select("doc, folder_id").eq("id", id).maybeSingle();
    if (error) fail(error);
    if (!data) throw new Error(it.errors.notFound);
    const row = data as { doc: unknown; folder_id: string | null };
    const doc = migrate(row.doc);
    return this.createBoard({ ...doc, title: it.copyOf(doc.title) }, row.folder_id);
  }

  async moveBoard(id: string, folderId: string | null): Promise<BoardSummary> {
    const { data, error } = await this.db
      .from("boards")
      .update({ folder_id: folderId })
      .eq("id", id)
      .select(COLUMNS)
      .maybeSingle();
    if (error) fail(error);
    if (!data) throw new Error(it.errors.notFound);
    return this.summarize(data as BoardRow);
  }

  async deleteBoard(id: string): Promise<void> {
    const { error } = await this.db.from("boards").delete().eq("id", id);
    if (error) fail(error);
  }

  async shareBoard(id: string): Promise<string> {
    const { data, error } = await this.db.rpc("share_board", { board: id });
    if (error) fail(error);
    return data as string;
  }

  async unshareBoard(id: string): Promise<void> {
    const { error } = await this.db.rpc("unshare_board", { board: id });
    if (error) fail(error);
  }

  async shareOf(id: string): Promise<string | null> {
    const { data, error } = await this.db.from("boards").select("share_slug").eq("id", id).maybeSingle();
    if (error) fail(error);
    if (!data) throw new Error(it.errors.notFound);
    return (data as { share_slug: string | null }).share_slug;
  }

  async getShared(slug: string): Promise<SharedBoard | null> {
    const { data, error } = await this.db.rpc("get_shared_board", { slug });
    if (error) fail(error);
    const row = (data as { title: string; doc: unknown }[] | null)?.[0];
    return row ? { title: row.title, doc: migrate(row.doc) } : null;
  }

  async listOrgBoards(orgId: string): Promise<OrgBoard[]> {
    const { data, error } = await this.db.rpc("org_boards", { p_org: orgId });
    if (error) fail(error);
    return (
      (data ?? []) as { id: string; title: string; doc: unknown; updated_at: string; mine: boolean; author: string }[]
    ).map((r) => {
      const doc = migrate(r.doc);
      return {
        id: r.id,
        title: r.title,
        updatedAt: r.updated_at,
        thumbnail: thumbnailOf(doc),
        phases: doc.phases.length,
        mine: r.mine,
        author: r.author ?? "",
      };
    });
  }

  async getOrgBoard(id: string): Promise<BoardDoc | null> {
    const { data, error } = await this.db.rpc("get_org_board", { p_board: id });
    if (error) fail(error);
    const row = (data as { doc: unknown }[] | null)?.[0];
    return row ? migrate(row.doc) : null;
  }

  async setBoardOrg(id: string, orgId: string | null): Promise<void> {
    const { error } = await this.db.rpc("set_board_org", { p_board: id, p_org: orgId });
    if (error) fail(error);
  }

  private static folderName(name: string): string {
    const n = name.trim();
    if (!n || n.length > 80) throw new Error(it.errors.folderName);
    return n;
  }

  async createFolder(name: string): Promise<Folder> {
    const { data, error } = await this.db
      .from("board_folders")
      .insert({ id: this.newId(), name: SupabaseBoardStore.folderName(name) })
      .select("id, name")
      .single();
    if (error) fail(error);
    return data as FolderRow;
  }

  async renameFolder(id: string, name: string): Promise<Folder> {
    const { data, error } = await this.db
      .from("board_folders")
      .update({ name: SupabaseBoardStore.folderName(name) })
      .eq("id", id)
      .select("id, name")
      .maybeSingle();
    if (error) fail(error);
    if (!data) throw new Error(it.errors.folderNotFound);
    return data as FolderRow;
  }

  async deleteFolder(id: string): Promise<void> {
    // Boards inside stay, outside any folder (foreign key `on delete set null`).
    const { error } = await this.db.from("board_folders").delete().eq("id", id);
    if (error) fail(error);
  }
}

/**
 * Copies boards and folders from one archive to another (e.g. this device → the account after
 * signing in). Returns how many boards were copied; the source is left untouched.
 */
export async function copyArchive(from: BoardStore, to: BoardStore): Promise<number> {
  const folders = new Map<string, string>();
  for (const f of await from.listFolders()) folders.set(f.id, (await to.createFolder(f.name)).id);
  let copied = 0;
  for (const s of await from.listBoards()) {
    const doc = await from.getBoard(s.id);
    if (!doc) continue;
    await to.createBoard(doc, s.folderId ? (folders.get(s.folderId) ?? null) : null);
    copied++;
  }
  return copied;
}
