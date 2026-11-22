/**
 * The cloud archive against a real Supabase project, with the publishable key only (never the
 * secret key), as real users do: RLS is exercised for real (criterion 10).
 *
 *   SUPABASE_TEST_URL=https://<ref>.supabase.co SUPABASE_TEST_KEY=sb_publishable_... \
 *   NODE_USE_ENV_PROXY=1 pnpm --filter @trama/board-store test
 *
 * The anonymous checks need only that. The signed-in checks also need two test accounts created
 * by hand in the project (Authentication → Users → Add user, «Auto confirm»):
 *   SUPABASE_TEST_USER_A=email:password  SUPABASE_TEST_USER_B=email:password
 * Their boards and folders are deleted at the end. Skipped when the variables are missing (CI).
 */
import { boardWithFormations, createBoard } from "@trama/board-core";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { memoryStore } from "./local";
import { copyArchive, SupabaseBoardStore } from "./supabase";

const url = process.env.SUPABASE_TEST_URL;
const key = process.env.SUPABASE_TEST_KEY;
const accounts = [process.env.SUPABASE_TEST_USER_A, process.env.SUPABASE_TEST_USER_B];
const options = { auth: { persistSession: false, autoRefreshToken: false } };

describe.skipIf(!url || !key)("Supabase: un visitatore anonimo", () => {
  it("cannot read the tables, cannot share, gets nothing from an unknown link", async () => {
    const anon = createClient(url!, key!, options);
    const boards = await anon.from("boards").select("id");
    expect(boards.data ?? []).toEqual([]);
    const folders = await anon.from("board_folders").select("id");
    expect(folders.data ?? []).toEqual([]);
    expect((await anon.rpc("share_board", { board: globalThis.crypto.randomUUID() })).error).not.toBeNull();
    expect((await anon.rpc("unshare_board", { board: globalThis.crypto.randomUUID() })).error).not.toBeNull();
    const link = await anon.rpc("get_shared_board", { slug: "nonesiste0000000000000" });
    expect(link.error).toBeNull();
    expect(link.data).toEqual([]);
    const insert = await anon.from("boards").insert({ title: "x", doc: createBoard() });
    expect(insert.error).not.toBeNull();
  });
});

describe.skipIf(!url || !key || accounts.some((a) => !a))(
  "archivio Supabase (progetto vero, due account di prova)",
  () => {
    let anon: SupabaseClient;
    const users: Array<{ client: SupabaseClient; store: SupabaseBoardStore }> = [];

    /** Leaves the test accounts empty. */
    async function clean() {
      for (const u of users) {
        for (const b of await u.store.listBoards()) await u.store.deleteBoard(b.id);
        for (const f of await u.store.listFolders()) await u.store.deleteFolder(f.id);
      }
    }

    beforeAll(async () => {
      anon = createClient(url!, key!, options);
      for (const account of accounts) {
        const [email, ...rest] = account!.split(":");
        const client = createClient(url!, key!, options);
        const signed = await client.auth.signInWithPassword({ email: email!, password: rest.join(":") });
        if (signed.error) throw signed.error;
        users.push({ client, store: new SupabaseBoardStore(client) });
      }
      await clean();
    }, 30_000);

    afterAll(clean);

    it("is a cloud archive that starts empty for a new user", async () => {
      const { store } = users[0]!;
      expect(store.kind).toBe("cloud");
      expect(await store.listBoards()).toEqual([]);
    });

    it("creates, reads, saves, duplicates, moves and deletes boards", async () => {
      const { store } = users[0]!;
      const created = await store.createBoard(boardWithFormations("4-3-3", "4-4-2", { title: "Uscita dal basso" }));
      expect(created).toMatchObject({ title: "Uscita dal basso", folderId: null, phases: 1 });
      expect(created.thumbnail.startsWith("<svg")).toBe(true);
      const doc = (await store.getBoard(created.id))!;
      expect(doc.id).toBe(created.id);
      expect(doc.entities).toHaveLength(22);

      const saved = await store.saveBoard({ ...doc, title: "Uscita dal basso 2" });
      expect(saved.title).toBe("Uscita dal basso 2");
      expect(saved.updatedAt >= created.updatedAt).toBe(true);

      const folder = await store.createFolder("Costruzione");
      await store.moveBoard(created.id, folder.id);
      const copy = await store.duplicateBoard(created.id);
      expect(copy).toMatchObject({ title: "Uscita dal basso 2 (copia)", folderId: folder.id });
      expect((await store.listBoards()).map((b) => b.title)).toEqual([
        "Uscita dal basso 2 (copia)",
        "Uscita dal basso 2",
      ]);

      await store.renameFolder(folder.id, "Costruzione dal basso");
      await store.deleteFolder(folder.id);
      expect((await store.listBoards()).every((b) => b.folderId === null)).toBe(true);
      await store.deleteBoard(copy.id);
      expect(await store.listBoards()).toHaveLength(1);
    });

    it("refuses invalid documents before sending them, and unknown folders", async () => {
      const { store } = users[0]!;
      const doc = createBoard({ title: "x" });
      await expect(store.saveBoard({ ...doc, phases: [] })).rejects.toThrow("non è valida");
      await expect(store.createBoard(doc, globalThis.crypto.randomUUID())).rejects.toThrow("Cartella non trovata");
    });

    it("criterion 10: another user can neither read nor change the boards", async () => {
      const [a, b] = users as [(typeof users)[0], (typeof users)[0]];
      const [mine] = await a.store.listBoards();
      expect(await b.store.listBoards()).toEqual([]);
      expect(await b.store.getBoard(mine!.id)).toBeNull();
      const doc = (await a.store.getBoard(mine!.id))!;
      await expect(b.store.saveBoard({ ...doc, title: "rubata" })).rejects.toThrow("non trovata");
      await b.store.deleteBoard(mine!.id);
      expect((await a.store.getBoard(mine!.id))?.title).toBe("Uscita dal basso 2");
    });

    it("shares a board by link with title and board only, and unshares it at once", async () => {
      const [a] = users;
      const [mine] = await a!.store.listBoards();
      const shared = await a!.client.rpc("share_board", { board: mine!.id });
      expect(shared.error).toBeNull();
      const slug = shared.data as string;
      expect(slug).toMatch(/^[A-Za-z0-9_-]{22}$/);
      const seen = await anon.rpc("get_shared_board", { slug });
      expect(seen.data).toEqual([{ title: "Uscita dal basso 2", doc: expect.objectContaining({ id: mine!.id }) }]);
      expect((await anon.rpc("share_board", { board: mine!.id })).error).not.toBeNull();
      expect((await anon.from("boards").select("id")).data ?? []).toEqual([]);
      await a!.client.rpc("unshare_board", { board: mine!.id });
      expect((await anon.rpc("get_shared_board", { slug })).data).toEqual([]);
    });

    it("shares through the archive: slug kept, read without an account, revoked", async () => {
      const [a, b] = users;
      const [mine] = await a!.store.listBoards();
      expect(await a!.store.shareOf(mine!.id)).toBeNull();
      const slug = await a!.store.shareBoard(mine!.id);
      expect(await a!.store.shareBoard(mine!.id)).toBe(slug);
      expect(await a!.store.shareOf(mine!.id)).toBe(slug);
      await expect(b!.store.shareBoard(mine!.id)).rejects.toThrow();
      const anonStore = new SupabaseBoardStore(anon);
      expect((await anonStore.getShared(slug))?.doc.id).toBe(mine!.id);
      await a!.store.unshareBoard(mine!.id);
      expect(await anonStore.getShared(slug)).toBeNull();
    });

    it("copies the boards of this device into the account", async () => {
      const [, b] = users;
      const local = memoryStore();
      const f = await local.createFolder("Dal telefono");
      await local.createBoard(createBoard({ title: "Locale 1" }), f.id);
      await local.createBoard(createBoard({ title: "Locale 2" }));
      expect(await copyArchive(local, b!.store)).toBe(2);
      const boards = await b!.store.listBoards();
      expect(boards.map((x) => x.title).sort()).toEqual(["Locale 1", "Locale 2"]);
      expect((await b!.store.listFolders()).map((x) => x.name)).toEqual(["Dal telefono"]);
    });
  },
);
