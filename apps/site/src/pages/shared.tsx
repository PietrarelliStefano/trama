/** A board shared from Trama Board (`/b/<slug>`, docs/PIANO_SITO.md §4): read-only, never indexed. */
import { boardView } from "../board";
import { renderDocument, type Assets } from "../html";
import { it } from "../it";
import { APP_URL } from "../site";
import { BoardFrame } from "./BoardFrame";

/** The Open Graph picture of a shared board (written on request by the function). */
export const sharedImagePath = (slug: string) => `/b/${slug}.png`;

/** The page of a shared board, or `null` when its document cannot be read. */
export function renderSharedBoard(slug: string, title: string, raw: unknown, assets: Assets): string | null {
  const view = boardView(raw, title);
  if (!view) return null;
  return renderDocument(
    {
      title: `${title} · ${it.shared.titleSuffix}`,
      description: it.shared.description,
      noindex: true,
      image: { path: sharedImagePath(slug), alt: it.og.boardAlt(title) },
    },
    <section className="board-page">
      <h1>{title}</h1>
      <BoardFrame view={view} id="board-doc" />
      <p className="muted">{it.shared.by}</p>
      <p>
        <a href={APP_URL}>{it.shared.make}</a>
      </p>
    </section>,
    assets,
    { scripts: [assets.player] },
  );
}

export function renderSharedMissing(assets: Assets): string {
  return renderDocument(
    { title: it.shared.missingTitle, description: it.shared.description, noindex: true },
    <section className="text">
      <h1>{it.shared.missingHeading}</h1>
      <p role="alert">{it.shared.missing}</p>
      <p>
        <a href={APP_URL}>{it.shared.make}</a>
      </p>
    </section>,
    assets,
  );
}
