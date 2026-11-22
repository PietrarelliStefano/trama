import { boardWithFormations, BoardValidationError, createBoard } from "@trama/board-core";
import { IDBFactory } from "fake-indexeddb";
import { describe, expect, it } from "vitest";
import { IndexedDbBackend, MemoryBackend } from "./backend";
import { LocalBoardStore } from "./local";
import type { BoardStore } from "./types";

/** Deterministic clock and ids, so the order of boards is testable. */
function options() {
  let t = Date.parse("2026-11-18T10:00:00Z");
  let n = 0;
  return {
    now: () => new Date((t += 1000)).toISOString(),
    newId: () => `id-${++n}`,
  };
}

const stores: Array<[string, () => BoardStore]> = [
  ["in memoria", () => new LocalBoardStore(new MemoryBackend(), options())],
  ["IndexedDB", () => new LocalBoardStore(new IndexedDbBackend(`test-${Math.random()}`, new IDBFactory()), options())],
];

describe.each(stores)("archivio locale (%s)", (_name, make) => {
  it("is local and starts empty", async () => {
    const s = make();
    expect(s.kind).toBe("local");
    expect(await s.listBoards()).toEqual([]);
    expect(await s.listFolders()).toEqual([]);
  });

  it("creates a board with a new id, timestamps and a thumbnail", async () => {
    const s = make();
    const summary = await s.createBoard(boardWithFormations("4-3-3", "4-4-2", { title: "Uscita dal basso" }));
    expect(summary).toMatchObject({ id: "id-1", title: "Uscita dal basso", folderId: null, phases: 1 });
    expect(summary.thumbnail.startsWith("<svg")).toBe(true);
    const doc = await s.getBoard("id-1");
    expect(doc?.id).toBe("id-1");
    expect(doc?.meta.createdAt).toBe(summary.createdAt);
    expect(doc?.entities).toHaveLength(22);
  });

  it("saves changes, updating title, time and order", async () => {
    const s = make();
    await s.createBoard(createBoard({ title: "Prima" }));
    await s.createBoard(createBoard({ title: "Seconda" }));
    expect((await s.listBoards()).map((b) => b.title)).toEqual(["Seconda", "Prima"]);
    const first = (await s.getBoard("id-1"))!;
    const saved = await s.saveBoard({ ...first, title: "Prima, rivista" });
    expect(saved.updatedAt > saved.createdAt).toBe(true);
    expect((await s.listBoards()).map((b) => b.title)).toEqual(["Prima, rivista", "Seconda"]);
  });

  it("refuses invalid documents and unknown boards", async () => {
    const s = make();
    await s.createBoard(createBoard());
    const doc = (await s.getBoard("id-1"))!;
    await expect(s.saveBoard({ ...doc, phases: [] })).rejects.toThrow(BoardValidationError);
    await expect(s.saveBoard({ ...doc, id: "nessuna" })).rejects.toThrow("Lavagna non trovata");
    expect(await s.getBoard("nessuna")).toBeNull();
  });

  it("duplicates a board as a copy in the same folder", async () => {
    const s = make();
    const f = await s.createFolder("Pressing");
    await s.createBoard(createBoard({ title: "Alto" }), f.id);
    const copy = await s.duplicateBoard("id-2");
    expect(copy).toMatchObject({ title: "Alto (copia)", folderId: f.id });
    expect(copy.id).not.toBe("id-2");
    expect((await s.getBoard(copy.id))?.title).toBe("Alto (copia)");
  });

  it("organises boards in folders", async () => {
    const s = make();
    const a = await s.createFolder("  Uscite  ");
    const b = await s.createFolder("Attacco");
    expect((await s.listFolders()).map((f) => f.name)).toEqual(["Attacco", "Uscite"]);
    await s.createBoard(createBoard(), a.id);
    await s.moveBoard("id-3", b.id);
    expect((await s.listBoards())[0]!.folderId).toBe(b.id);
    await s.renameFolder(b.id, "Fase offensiva");
    await s.deleteFolder(b.id);
    expect((await s.listBoards())[0]!.folderId).toBeNull();
    expect((await s.listFolders()).map((f) => f.name)).toEqual(["Uscite"]);
  });

  it("validates folder names and references", async () => {
    const s = make();
    await expect(s.createFolder("   ")).rejects.toThrow("non può essere vuoto");
    await expect(s.createBoard(createBoard(), "nessuna")).rejects.toThrow("Cartella non trovata");
    await expect(s.renameFolder("nessuna", "x")).rejects.toThrow("Cartella non trovata");
  });

  it("shares a board by link, keeps the link across saves, and revokes it at once", async () => {
    const s = make();
    await s.createBoard(createBoard({ title: "Pressing alto" }));
    expect(await s.shareOf("id-1")).toBeNull();
    const slug = await s.shareBoard("id-1");
    expect(slug).toMatch(/^[A-Za-z0-9_-]{22}$/);
    expect(await s.shareBoard("id-1")).toBe(slug);
    const doc = (await s.getBoard("id-1"))!;
    await s.saveBoard({ ...doc, title: "Pressing alto, rivisto" });
    expect(await s.shareOf("id-1")).toBe(slug);
    expect((await s.getShared(slug))?.title).toBe("Pressing alto, rivisto");
    const copy = await s.duplicateBoard("id-1");
    expect(await s.shareOf(copy.id)).toBeNull();
    await s.unshareBoard("id-1");
    expect(await s.getShared(slug)).toBeNull();
    expect(await s.shareOf("id-1")).toBeNull();
  });

  it("deletes boards", async () => {
    const s = make();
    await s.createBoard(createBoard());
    await s.deleteBoard("id-1");
    expect(await s.listBoards()).toEqual([]);
    expect(await s.getBoard("id-1")).toBeNull();
  });

  it("keeps a stored copy: changing the returned document does not change the archive", async () => {
    const s = make();
    await s.createBoard(createBoard({ title: "Originale" }));
    const doc = (await s.getBoard("id-1"))!;
    doc.title = "Cambiato in memoria";
    expect((await s.getBoard("id-1"))?.title).toBe("Originale");
  });
});

describe("IndexedDB", () => {
  it("keeps boards across reopenings of the same database", async () => {
    const factory = new IDBFactory();
    const first = new LocalBoardStore(new IndexedDbBackend("persist", factory), options());
    await first.createBoard(createBoard({ title: "Resta" }));
    const again = new LocalBoardStore(new IndexedDbBackend("persist", factory), options());
    expect((await again.listBoards()).map((b) => b.title)).toEqual(["Resta"]);
  });
});
