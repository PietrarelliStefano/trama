import { Menu, TextDialog, useConfirm } from "@trama/ui";
import type { BoardDoc } from "@trama/board-core";
import type { BoardSummary, Folder, OrgBoard } from "@trama/board-store";
import { useCallback, useEffect, useState, type DragEvent } from "react";
import { openBoard } from "../../App";
import { formatWhen } from "./format";
import { it } from "../../it";
import { NewBoardDialog } from "./NewBoardDialog";
import { copyArchive } from "@trama/board-store";
import { useSession } from "../../session";
import { localStore } from "../../store";
import { SuiteNav } from "../../SuiteNav";
import { useTeam } from "../../team/team";
import { Presentation } from "./Presentation";
import { collectionOrder, collectionPdf } from "./boardPdf";
import { download } from "./download";
import { useEntitlement } from "../../rights";
import { fileName } from "@trama/board-export";

const DRAG_TYPE = "application/x-trama-board";

type Filter = { kind: "all" } | { kind: "none" } | { kind: "org" } | { kind: "folder"; id: string };

export function Home() {
  const session = useSession();
  const { store } = session;
  const [localCount, setLocalCount] = useState(0);
  const [info, setInfo] = useState("");
  const [boards, setBoards] = useState<BoardSummary[] | null>(null);
  const [folders, setFolders] = useState<Folder[]>([]);
  const [filter, setFilter] = useState<Filter>({ kind: "all" });
  const [creating, setCreating] = useState(false);
  const [askConfirm, confirmDialog] = useConfirm();
  // Drag a board onto a folder of the column to move it (the «Sposta in» list stays for the keyboard).
  const [dropOn, setDropOn] = useState<string | null>(null);
  const [error, setError] = useState("");
  // The organisation's library (only in the account): boards its staff shared.
  const { orgId } = useTeam();
  const library = store.kind === "cloud" && !!orgId && !!store.listOrgBoards;
  const [orgBoards, setOrgBoards] = useState<OrgBoard[]>([]);
  const [viewing, setViewing] = useState<BoardDoc | null>(null);
  // Collection (playbook): the boards of the open folder, by title.
  const [presentingAll, setPresentingAll] = useState<BoardDoc[] | null>(null);
  const [collectionBusy, setCollectionBusy] = useState(false);
  const [paper, setPaper] = useState(false);
  const boardRight = useEntitlement("board");
  // Folder name dialog: a new folder, or the folder being renamed.
  const [naming, setNaming] = useState<{ kind: "new" } | { kind: "rename"; folder: Folder } | null>(null);

  const reload = useCallback(async () => {
    const [b, f, o] = await Promise.all([
      store.listBoards(),
      store.listFolders(),
      library && orgId ? store.listOrgBoards!(orgId) : Promise.resolve([]),
    ]);
    setBoards(b);
    setFolders(f);
    setOrgBoards(o);
    // Signed in: offer to copy the boards kept only in this browser.
    setLocalCount(store.kind === "cloud" ? (await localStore.listBoards()).length : 0);
  }, [store, library, orgId]);
  useEffect(() => {
    if (session.loading) return;
    setFilter({ kind: "all" });
    reload().catch((e: Error) => setError(e.message));
  }, [reload, session.loading]);

  const act = (fn: () => Promise<unknown>) => () => {
    setError("");
    fn()
      .then(reload)
      .catch((e: Error) => setError(e.message));
  };

  const shown = (boards ?? []).filter((b) =>
    filter.kind === "all"
      ? true
      : filter.kind === "none"
        ? b.folderId === null
        : filter.kind === "folder"
          ? b.folderId === filter.id
          : false,
  );
  const currentFolder = filter.kind === "folder" ? folders.find((f) => f.id === filter.id) : undefined;
  const collectionDocs = async () => {
    const docs = await Promise.all(collectionOrder(shown).map((b) => store.getBoard(b.id)));
    return docs.filter((d): d is BoardDoc => !!d);
  };
  const collection = async (fn: (docs: BoardDoc[]) => Promise<void> | void) => {
    setError("");
    setCollectionBusy(true);
    try {
      await fn(await collectionDocs());
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setCollectionBusy(false);
    }
  };

  const saveFolderName = (name: string) => {
    const current = naming;
    setNaming(null);
    if (current?.kind === "rename") return act(() => store.renameFolder(current.folder.id, name))();
    act(async () => {
      const f = await store.createFolder(name);
      setFilter({ kind: "folder", id: f.id });
    })();
  };

  const drop = (folderId: string | null) => ({
    onDragOver: (e: DragEvent) => {
      if (!e.dataTransfer.types.includes(DRAG_TYPE)) return;
      e.preventDefault();
      setDropOn(folderId ?? "");
    },
    onDragLeave: () => setDropOn(null),
    onDrop: (e: DragEvent) => {
      const id = e.dataTransfer.getData(DRAG_TYPE);
      setDropOn(null);
      if (id) act(() => store.moveBoard(id, folderId))();
    },
  });

  return (
    <div className="home">
      <SuiteNav current="board" />
      <header className="top">
        <div className="stack tight">
          <div className="eyebrow">{it.boardHome.eyebrow}</div>
          <h1 className="team-name">{it.boards}</h1>
          {boards && <span className="muted">{it.boardHome.count(boards.length, folders.length)}</span>}
        </div>
        <div className="row">
          <button className="primary" onClick={() => setCreating(true)}>
            {it.newBoard}
          </button>
        </div>
      </header>
      <p className="notice">{session.user ? it.cloudNotice(session.user.email ?? "") : it.localNotice}</p>
      {localCount > 0 && (
        <p className="notice row">
          <span>{it.importLocal(localCount)}</span>
          <button
            className="primary"
            onClick={act(async () => {
              // Copy first; only when everything is in the account, empty this browser.
              const n = await copyArchive(localStore, store);
              for (const b of await localStore.listBoards()) await localStore.deleteBoard(b.id);
              for (const f of await localStore.listFolders()) await localStore.deleteFolder(f.id);
              setInfo(it.imported(n));
            })}
          >
            {it.importAction}
          </button>
        </p>
      )}
      {info && (
        <p className="notice" role="status">
          {info}
        </p>
      )}
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      <div className="board-home layout">
        <nav className="folders" aria-label={it.folders}>
          <button className={filter.kind === "all" ? "on" : ""} onClick={() => setFilter({ kind: "all" })}>
            {it.allBoards}
          </button>
          <button
            {...drop(null)}
            className={`${filter.kind === "none" ? "on" : ""}${dropOn === "" ? " drop" : ""}`}
            onClick={() => setFilter({ kind: "none" })}
          >
            {it.noFolder}
          </button>
          {library && (
            <button className={filter.kind === "org" ? "on" : ""} onClick={() => setFilter({ kind: "org" })}>
              {it.boardHome.org} {orgBoards.length > 0 && <span className="badge">{orgBoards.length}</span>}
            </button>
          )}
          {folders.map((f) => (
            <button
              key={f.id}
              {...drop(f.id)}
              className={`${filter.kind === "folder" && filter.id === f.id ? "on" : ""}${dropOn === f.id ? " drop" : ""}`}
              onClick={() => setFilter({ kind: "folder", id: f.id })}
            >
              {f.name}
            </button>
          ))}
          <button className="ghost" onClick={() => setNaming({ kind: "new" })}>
            + {it.newFolder}
          </button>
          {folders.length > 0 && <span className="muted small">{it.boardHome.dragHint}</span>}
          {currentFolder && shown.length > 0 && (
            <div className="folder-actions stack tight" aria-label={it.boardHome.collection}>
              <span className="muted small">{it.boardHome.collectionHint}</span>
              <button disabled={collectionBusy} onClick={() => void collection((docs) => setPresentingAll(docs))}>
                {it.boardHome.presentCollection}
              </button>
              <button
                disabled={collectionBusy}
                onClick={() =>
                  void collection(async (docs) =>
                    download(
                      await collectionPdf(currentFolder.name, docs, {
                        layout: "page",
                        paper,
                        watermark: !boardRight.active || boardRight.tier === "free",
                      }),
                      fileName({ title: currentFolder.name }, "pdf"),
                    ),
                  )
                }
              >
                {collectionBusy ? it.pdfPreparing : it.boardHome.collectionPdf}
              </button>
              <label className="row small">
                <input type="checkbox" checked={paper} onChange={(e) => setPaper(e.target.checked)} />
                {it.pdfPaper}
              </label>
            </div>
          )}
          {currentFolder && (
            <div className="folder-actions">
              <button className="ghost" onClick={() => setNaming({ kind: "rename", folder: currentFolder })}>
                {it.rename}
              </button>
              <button
                className="ghost danger"
                onClick={act(async () => {
                  await store.deleteFolder(currentFolder.id);
                  setFilter({ kind: "all" });
                })}
              >
                {it.delete}
              </button>
            </div>
          )}
        </nav>

        <main>
          {filter.kind === "org" ? (
            orgBoards.length === 0 ? (
              <section className="panel stack empty-state">
                <h2>{it.boardHome.orgEmptyTitle}</h2>
                <p className="muted">{it.boardHome.orgEmpty}</p>
              </section>
            ) : (
              <ul className="grid">
                {orgBoards.map((b) => (
                  <li key={b.id} className="card">
                    <button
                      className="thumb"
                      aria-label={`${it.boardHome.view}: ${b.title}`}
                      onClick={() =>
                        b.mine ? openBoard(b.id) : act(async () => setViewing(await store.getOrgBoard!(b.id)))()
                      }
                    >
                      <span dangerouslySetInnerHTML={{ __html: b.thumbnail }} />
                    </button>
                    <div className="card-body">
                      <h2>{b.title}</h2>
                      <p className="muted">
                        {it.phases(b.phases)} · {b.mine ? it.boardHome.byMe : it.boardHome.by(b.author)} ·{" "}
                        {it.edited(formatWhen(b.updatedAt))}
                      </p>
                      <div className="card-actions">
                        {b.mine ? (
                          <button onClick={act(() => store.setBoardOrg!(b.id, null))}>{it.boardHome.unshareOrg}</button>
                        ) : (
                          <>
                            <button onClick={act(async () => setViewing(await store.getOrgBoard!(b.id)))}>
                              {it.boardHome.view}
                            </button>
                            <button
                              onClick={act(async () => {
                                const doc = await store.getOrgBoard!(b.id);
                                if (!doc) return;
                                await store.createBoard({
                                  ...doc,
                                  id: globalThis.crypto.randomUUID(),
                                  title: it.boardHome.copyTitle(doc.title),
                                });
                                setInfo(it.boardHome.copied(doc.title));
                              })}
                            >
                              {it.boardHome.copy}
                            </button>
                          </>
                        )}
                      </div>
                    </div>
                  </li>
                ))}
              </ul>
            )
          ) : boards === null ? (
            <p className="muted">{it.loading}</p>
          ) : shown.length === 0 ? (
            <section className="panel stack empty-state">
              <h2>{boards.length ? it.boardHome.emptyFolder : it.boardHome.emptyTitle}</h2>
              <p className="muted">{boards.length ? it.empty : it.boardHome.emptyHint}</p>
              <div>
                <button className="tile-new" onClick={() => setCreating(true)}>
                  {it.boardHome.newTile}
                </button>
              </div>
            </section>
          ) : (
            <ul className="grid">
              <li>
                <button className="tile-new" onClick={() => setCreating(true)}>
                  {it.boardHome.newTile}
                </button>
              </li>
              {shown.map((b) => (
                <li
                  key={b.id}
                  className="card"
                  draggable
                  onDragStart={(e) => {
                    e.dataTransfer.setData(DRAG_TYPE, b.id);
                    e.dataTransfer.effectAllowed = "move";
                  }}
                >
                  <button className="thumb" onClick={() => openBoard(b.id)} aria-label={`${it.open}: ${b.title}`}>
                    <span dangerouslySetInnerHTML={{ __html: b.thumbnail }} />
                  </button>
                  <div className="card-body">
                    <h2>{b.title}</h2>
                    <p className="muted">
                      {it.phases(b.phases)} · {it.edited(formatWhen(b.updatedAt))}
                    </p>
                    <div className="card-actions">
                      {folders.length > 0 && (
                        <select
                          aria-label={it.moveTo}
                          value={b.folderId ?? ""}
                          onChange={(e) => act(() => store.moveBoard(b.id, e.target.value || null))()}
                        >
                          <option value="">{it.noFolder}</option>
                          {folders.map((f) => (
                            <option key={f.id} value={f.id}>
                              {f.name}
                            </option>
                          ))}
                        </select>
                      )}
                      <Menu
                        label={it.boardHome.more(b.title)}
                        items={[
                          { label: it.duplicate, onSelect: act(() => store.duplicateBoard(b.id)) },
                          ...(library
                            ? [
                                {
                                  label: b.orgId ? it.boardHome.unshareOrg : it.boardHome.shareOrg,
                                  onSelect: act(() => store.setBoardOrg!(b.id, b.orgId ? null : orgId)),
                                },
                              ]
                            : []),
                          {
                            label: it.delete,
                            danger: true,
                            onSelect: act(async () => {
                              if (
                                await askConfirm(it.boardHome.confirmDelete(b.title), {
                                  action: it.delete,
                                  danger: true,
                                })
                              )
                                await store.deleteBoard(b.id);
                            }),
                          },
                        ]}
                      />
                      {library && b.orgId && <span className="badge">{it.boardHome.inOrg}</span>}
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </main>
      </div>
      {confirmDialog}
      <TextDialog
        open={!!naming}
        title={naming?.kind === "rename" ? it.renameFolder : it.newFolder}
        label={it.folderName}
        initial={naming?.kind === "rename" ? naming.folder.name : it.newFolder}
        action={naming?.kind === "rename" ? it.rename : it.create}
        onClose={() => setNaming(null)}
        onSubmit={saveFolderName}
      />
      {viewing && <Presentation doc={viewing} onClose={() => setViewing(null)} />}
      {presentingAll && <Presentation docs={presentingAll} onClose={() => setPresentingAll(null)} />}
      <NewBoardDialog
        open={creating}
        folders={folders}
        folderId={filter.kind === "folder" ? filter.id : null}
        onClose={() => setCreating(false)}
        onCreated={(id) => {
          setCreating(false);
          openBoard(id);
        }}
      />
    </div>
  );
}
