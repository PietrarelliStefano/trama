import type { BoardSummary, Folder } from "@mind/board-store";
import icon from "@mind/tokens/icons/boardmind-icon.svg";
import { useCallback, useEffect, useState } from "react";
import { openBoard } from "./App";
import { formatWhen } from "./format";
import { it } from "./it";
import { NewBoardDialog } from "./NewBoardDialog";
import { copyArchive } from "@mind/board-store";
import { useSession } from "./session";
import { SignInDialog } from "./SignIn";
import { localStore } from "./store";

type Filter = { kind: "all" } | { kind: "none" } | { kind: "folder"; id: string };

export function Home() {
  const session = useSession();
  const { store } = session;
  const [signingIn, setSigningIn] = useState(false);
  const [localCount, setLocalCount] = useState(0);
  const [info, setInfo] = useState("");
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
    // Signed in: offer to copy the boards kept only in this browser.
    setLocalCount(store.kind === "cloud" ? (await localStore.listBoards()).length : 0);
  }, [store]);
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
        <div className="brand">
          <img src={icon} alt="" width={36} height={36} />
          <h1>{it.app}</h1>
        </div>
        <div className="row">
          {session.accounts &&
            (session.user ? (
              <button className="ghost" onClick={() => void session.signOut()}>
                {it.signOut}
              </button>
            ) : (
              <button onClick={() => setSigningIn(true)}>{it.signIn}</button>
            ))}
          <button className="primary" onClick={() => setCreating(true)}>
            {it.newBoard}
          </button>
        </div>
      </header>
      <p className="notice">
        {session.user
          ? it.cloudNotice(session.user.email ?? "")
          : session.accounts
            ? it.localNoticeAccounts
            : it.localNotice}
      </p>
      {session.authError && !session.user && (
        <p className="error pad" role="alert">
          {it.signInError(session.authError)}
        </p>
      )}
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
      <SignInDialog open={signingIn} onClose={() => setSigningIn(false)} />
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
