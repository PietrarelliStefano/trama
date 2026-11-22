/** The read-only link of a board (§9.1, v0.2): create, copy, open, revoke. */
import type { BoardStore } from "@trama/board-store";
import { useEffect, useState } from "react";
import { it } from "../../it";

export const sharedBoardUrl = (slug: string) => `${location.origin}${location.pathname}#/lavagna/${slug}`;

export function ShareBoard({
  store,
  boardId,
  flush,
}: {
  store: BoardStore;
  boardId: string;
  flush: () => Promise<void>;
}) {
  const [slug, setSlug] = useState<string | null | undefined>(undefined);
  const [error, setError] = useState("");
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    let live = true;
    store.shareOf(boardId).then(
      (s) => live && setSlug(s),
      () => live && setSlug(null),
    );
    return () => {
      live = false;
    };
  }, [store, boardId]);

  const run = async (fn: () => Promise<void>) => {
    setError("");
    try {
      await fn();
    } catch (e) {
      setError((e as Error).message);
    }
  };

  return (
    <details className="share" name="board-menu">
      <summary>{it.share}</summary>
      <div className="menu">
        <p className="muted small">{it.shareNote}</p>
        {store.kind === "local" && <p className="muted small">{it.shareLocal}</p>}
        {slug === null && (
          <button
            className="primary"
            onClick={() =>
              run(async () => {
                // The link shows what is stored: write the latest edit first.
                await flush();
                setSlug(await store.shareBoard(boardId));
              })
            }
          >
            {it.shareCreate}
          </button>
        )}
        {slug && (
          <>
            <label className="field">
              <span>{it.shareLink}</span>
              <input readOnly value={sharedBoardUrl(slug)} onFocus={(e) => e.target.select()} />
            </label>
            <button
              onClick={() =>
                run(async () => {
                  await navigator.clipboard.writeText(sharedBoardUrl(slug));
                  setCopied(true);
                })
              }
            >
              {copied ? it.shareCopied : it.shareCopy}
            </button>
            <a className="button ghost" href={sharedBoardUrl(slug)} target="_blank" rel="noreferrer">
              {it.shareOpen}
            </a>
            <button
              className="ghost danger"
              onClick={() =>
                run(async () => {
                  await store.unshareBoard(boardId);
                  setSlug(null);
                  setCopied(false);
                })
              }
            >
              {it.shareRevoke}
            </button>
          </>
        )}
        {error && (
          <p className="error" role="alert">
            {error}
          </p>
        )}
      </div>
    </details>
  );
}
