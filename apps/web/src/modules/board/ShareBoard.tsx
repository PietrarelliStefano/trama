/** The read-only link of a board (§9.1, v0.2): create, copy, open, revoke. */
import type { BoardStore } from "@trama/board-store";
import { useEffect, useState } from "react";
import { it } from "../../it";
import { SITE_URL } from "./library";

/**
 * The read-only link: on the site (`tramafootball.com/b/<slug>`, server-written page with a picture for the chats,
 * docs/PIANO_SITO.md S7) once `VITE_SITE_URL` is set and the board is in the account; the app's own page otherwise
 * (without an account the link lives in this browser, which the site cannot read).
 */
export const sharedBoardUrl = (slug: string, cloud: boolean, site = SITE_URL) =>
  cloud && site ? `${site}/b/${slug}` : `${location.origin}${location.pathname}#/lavagna/${slug}`;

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
  const url = (s: string) => sharedBoardUrl(s, store.kind === "cloud");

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
              <input readOnly value={url(slug)} onFocus={(e) => e.target.select()} />
            </label>
            <button
              onClick={() =>
                run(async () => {
                  await navigator.clipboard.writeText(url(slug));
                  setCopied(true);
                })
              }
            >
              {copied ? it.shareCopied : it.shareCopy}
            </button>
            <a className="button ghost" href={url(slug)} target="_blank" rel="noreferrer">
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
