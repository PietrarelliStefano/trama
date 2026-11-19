import type { BoardSummary, Folder } from "@mind/board-store";
import { useCallback, useEffect, useState } from "react";
import { openBoard } from "./App";
import { formatWhen } from "./format";
import { it } from "./it";
import { NewBoardDialog } from "./NewBoardDialog";
import { store } from "./store";

type Filter = { kind: "all" } | { kind: "none" } | { kind: "folder"; id: string };

export function Home() {
  const [boards, setBoards] = useState<BoardSummary[] | null>(null);
  const [folders, setFolders] = useState<Folder[]>([]);
  const [filter, setFilter] = useState<Filter>({ kind: "all" });
  const [creating, setCreating] = useState(false);
  const [confirm, setConfirm] = useState<string | null>(null);
  const [error, setError] = useState("");

  const reload = useCallback(async () => {
    const [b, f] = await Promise.all([store.listBoards(), store.listFolders()]);
    setBoards(b);
    setFolders(f);
  }, []);
  useEffect(() => {
    reload().catch((e: Error) => setError(e.message));
  }, [reload]);

  const act = (fn: () => Promise<unknown>) => () => {
    setError("");
    fn()
      .then(reload)
      .catch((e: Error) => setError(e.message));
  };

  const shown = (boards ?? []).filter((b) =>
    filter.kind === "all" ? true : filter.kind === "none" ? b.folderId === null : b.folderId === filter.id,
  );
  const currentFolder = filter.kind === "folder" ? folders.find((f) => f.id === filter.id) : undefined;

  const newFolder = async () => {
    const name = window.prompt(it.folderName, it.newFolder);
    if (name === null) return;
    act(async () => {
      const f = await store.createFolder(name);
      setFilter({ kind: "folder", id: f.id });
    })();
  };

  const renameFolder = (f: Folder) => {
    const name = window.prompt(it.folderName, f.name);
    if (name !== null) act(() => store.renameFolder(f.id, name))();
  };

  return (
    <div className="home">
      <header className="top">
        <h1>{it.app}</h1>
        <button className="primary" onClick={() => setCreating(true)}>
          {it.newBoard}
        </button>
      </header>
      <p className="notice">{it.localNotice}</p>
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      <div className="layout">
        <nav className="folders" aria-label={it.folders}>
          <button className={filter.kind === "all" ? "on" : ""} onClick={() => setFilter({ kind: "all" })}>
            {it.allBoards}
          </button>
          <button className={filter.kind === "none" ? "on" : ""} onClick={() => setFilter({ kind: "none" })}>
            {it.noFolder}
          </button>
          {folders.map((f) => (
            <button
              key={f.id}
              className={filter.kind === "folder" && filter.id === f.id ? "on" : ""}
              onClick={() => setFilter({ kind: "folder", id: f.id })}
            >
              {f.name}
            </button>
          ))}
          <button className="ghost" onClick={newFolder}>
            + {it.newFolder}
          </button>
          {currentFolder && (
            <div className="folder-actions">
              <button className="ghost" onClick={() => renameFolder(currentFolder)}>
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
          {boards === null ? (
            <p className="muted">{it.loading}</p>
          ) : shown.length === 0 ? (
            <p className="muted">{it.empty}</p>
          ) : (
            <ul className="grid">
              {shown.map((b) => (
                <li key={b.id} className="card">
                  <button className="thumb" onClick={() => openBoard(b.id)} aria-label={`${it.open}: ${b.title}`}>
                    <span dangerouslySetInnerHTML={{ __html: b.thumbnail }} />
                  </button>
                  <div className="card-body">
                    <h2>{b.title}</h2>
                    <p className="muted">
                      {it.phases(b.phases)} · {it.edited(formatWhen(b.updatedAt))}
                    </p>
                    <div className="card-actions">
                      <button onClick={act(() => store.duplicateBoard(b.id))}>{it.duplicate}</button>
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
                      {confirm === b.id ? (
                        <>
                          <button className="danger" onClick={act(() => store.deleteBoard(b.id))}>
                            {it.confirmDelete}
                          </button>
                          <button onClick={() => setConfirm(null)}>{it.cancel}</button>
                        </>
                      ) : (
                        <button className="danger" onClick={() => setConfirm(b.id)}>
                          {it.delete}
                        </button>
                      )}
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </main>
      </div>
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
