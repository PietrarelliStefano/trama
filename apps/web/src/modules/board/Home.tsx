import {
  AddCard,
  Button,
  EmptyState,
  MediaCard,
  MediaGrid,
  Menu,
  NavFooter,
  NavItem,
  NavList,
  PageHeader,
  Select,
  SideLayout,
  TextDialog,
  useConfirm,
} from "@trama/ui";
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
import { collectionOrder } from "./collection";
import { download } from "./download";
import { useEntitlement } from "../../rights";
import { useBoardFeatures } from "../../billing/useBoardFeatures";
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
  const features = useBoardFeatures();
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
      <PageHeader
        eyebrow={it.boardHome.eyebrow}
        title={it.boards}
        meta={boards ? it.boardHome.count(boards.length, folders.length) : undefined}
        actions={
          <Button variant="primary" onClick={() => setCreating(true)}>
            {it.newBoard}
          </Button>
        }
      />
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
      <SideLayout
        side={
          <NavList label={it.folders}>
            <NavItem active={filter.kind === "all"} onClick={() => setFilter({ kind: "all" })}>
              {it.allBoards}
            </NavItem>
            <NavItem
              {...drop(null)}
              active={filter.kind === "none"}
              dropping={dropOn === ""}
              onClick={() => setFilter({ kind: "none" })}
            >
              {it.noFolder}
            </NavItem>
            {library && (
              <NavItem active={filter.kind === "org"} onClick={() => setFilter({ kind: "org" })}>
                {it.boardHome.org} {orgBoards.length > 0 && <span className="badge">{orgBoards.length}</span>}
              </NavItem>
            )}
            {folders.map((f) => (
              <NavItem
                key={f.id}
                {...drop(f.id)}
                active={filter.kind === "folder" && filter.id === f.id}
                dropping={dropOn === f.id}
                onClick={() => setFilter({ kind: "folder", id: f.id })}
              >
                {f.name}
              </NavItem>
            ))}
            <Button variant="quiet" size="sm" onClick={() => setNaming({ kind: "new" })}>
              + {it.newFolder}
            </Button>
            {folders.length > 0 && <span className="muted small">{it.boardHome.dragHint}</span>}
            {currentFolder && shown.length > 0 && (
              <NavFooter label={it.boardHome.collection}>
                <span className="muted small">{it.boardHome.collectionHint}</span>
                <Button
                  size="sm"
                  disabled={collectionBusy}
                  onClick={() =>
                    features.presentation
                      ? void collection((docs) => setPresentingAll(docs))
                      : (location.hash = "#/piani")
                  }
                >
                  {it.boardHome.presentCollection}
                </Button>
                <Button
                  size="sm"
                  disabled={collectionBusy}
                  onClick={() =>
                    void collection(async (docs) =>
                      download(
                        await (
                          await import("./boardPdf")
                        ).collectionPdf(currentFolder.name, docs, {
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
                </Button>
                <label className="small">
                  <input type="checkbox" checked={paper} onChange={(e) => setPaper(e.target.checked)} />
                  {it.pdfPaper}
                </label>
              </NavFooter>
            )}
            {currentFolder && (
              <NavFooter>
                <Button variant="quiet" size="sm" onClick={() => setNaming({ kind: "rename", folder: currentFolder })}>
                  {it.rename}
                </Button>
                <Button
                  variant="quiet"
                  size="sm"
                  onClick={act(async () => {
                    await store.deleteFolder(currentFolder.id);
                    setFilter({ kind: "all" });
                  })}
                >
                  {it.delete}
                </Button>
              </NavFooter>
            )}
          </NavList>
        }
      >
        {filter.kind === "org" ? (
          orgBoards.length === 0 ? (
            <EmptyState title={it.boardHome.orgEmptyTitle} text={it.boardHome.orgEmpty} />
          ) : (
            <MediaGrid>
              {orgBoards.map((b) => (
                <MediaCard
                  key={b.id}
                  svg={b.thumbnail}
                  openLabel={`${it.boardHome.view}: ${b.title}`}
                  onOpen={() =>
                    b.mine ? openBoard(b.id) : act(async () => setViewing(await store.getOrgBoard!(b.id)))()
                  }
                  title={b.title}
                  meta={`${it.phases(b.phases)} · ${b.mine ? it.boardHome.byMe : it.boardHome.by(b.author)} · ${it.edited(formatWhen(b.updatedAt))}`}
                  actions={
                    b.mine ? (
                      <Button size="sm" onClick={act(() => store.setBoardOrg!(b.id, null))}>
                        {it.boardHome.unshareOrg}
                      </Button>
                    ) : (
                      <>
                        <Button size="sm" onClick={act(async () => setViewing(await store.getOrgBoard!(b.id)))}>
                          {it.boardHome.view}
                        </Button>
                        <Button
                          size="sm"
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
                        </Button>
                      </>
                    )
                  }
                />
              ))}
            </MediaGrid>
          )
        ) : boards === null ? (
          <p className="muted">{it.loading}</p>
        ) : shown.length === 0 ? (
          <EmptyState
            title={boards.length ? it.boardHome.emptyFolder : it.boardHome.emptyTitle}
            text={boards.length ? it.empty : it.boardHome.emptyHint}
            action={<Button onClick={() => setCreating(true)}>{it.boardHome.newTile}</Button>}
          />
        ) : (
          <MediaGrid>
            <li>
              <AddCard onClick={() => setCreating(true)}>{it.boardHome.newTile}</AddCard>
            </li>
            {shown.map((b) => (
              <MediaCard
                key={b.id}
                draggable
                onDragStart={(e) => {
                  e.dataTransfer.setData(DRAG_TYPE, b.id);
                  e.dataTransfer.effectAllowed = "move";
                }}
                svg={b.thumbnail}
                openLabel={`${it.open}: ${b.title}`}
                onOpen={() => openBoard(b.id)}
                title={b.title}
                meta={`${it.phases(b.phases)} · ${it.edited(formatWhen(b.updatedAt))}`}
                actions={
                  <>
                    {folders.length > 0 && (
                      <Select
                        aria-label={it.moveTo}
                        value={b.folderId ?? ""}
                        onChange={(e) => act(() => store.moveBoard(b.id, e.target.value || null))()}
                        options={[
                          { value: "", label: it.noFolder },
                          ...folders.map((f) => ({ value: f.id, label: f.name })),
                        ]}
                      />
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
                  </>
                }
              />
            ))}
          </MediaGrid>
        )}
      </SideLayout>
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
