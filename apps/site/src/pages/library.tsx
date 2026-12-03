/** The public library (docs/PIANO_SITO.md §5.2): the list by category and one page per exercise, both indexed. */
import { boardView } from "../board";
import { LIBRARY_CATEGORIES, type LibraryRow } from "../data";
import { renderDocument, type Assets } from "../html";
import { it } from "../it";
import { absolute, appCopyUrl } from "../site";
import { BoardFrame } from "./BoardFrame";

export const libraryPath = (slug: string) => `/libreria/${slug}`;
export const previewPath = (slug: string) => `/libreria/${slug}.svg`;
/** The Open Graph picture of an exercise (PNG, written on request by the function). */
export const ogImagePath = (slug: string) => `/libreria/${slug}.png`;

function ItemCard({ row }: { row: LibraryRow }) {
  return (
    <li>
      <a href={libraryPath(row.slug)}>
        <img src={previewPath(row.slug)} alt={it.library.preview(row.title)} width={210} height={136} loading="lazy" />
        <h3>{row.title}</h3>
      </a>
      <p>{row.summary}</p>
    </li>
  );
}

export function renderLibrary(rows: readonly LibraryRow[], assets: Assets): string {
  const groups = LIBRARY_CATEGORIES.map((c) => ({ c, items: rows.filter((r) => r.category === c) })).filter(
    (g) => g.items.length,
  );
  return renderDocument(
    {
      title: it.library.title,
      description: it.library.description,
      path: "/libreria",
      jsonLd: [
        {
          "@context": "https://schema.org",
          "@type": "CollectionPage",
          name: it.library.heading,
          description: it.library.description,
          url: absolute("/libreria"),
          inLanguage: "it",
        },
      ],
    },
    <section className="library">
      <h1>{it.library.heading}</h1>
      <p className="lead">{it.library.lead}</p>
      {groups.length === 0 && <p>{it.library.empty}</p>}
      {groups.map(({ c, items }) => (
        <section key={c} id={c} aria-labelledby={`cat-${c}`}>
          <h2 id={`cat-${c}`}>{it.library.categories[c]}</h2>
          <ul className="cards">
            {items.map((row) => (
              <ItemCard key={row.slug} row={row} />
            ))}
          </ul>
        </section>
      ))}
    </section>,
    assets,
  );
}

/** One exercise, or `null` when its document cannot be read (404). `all`: the library, for «more of the same». */
export function renderLibraryItem(row: LibraryRow, all: readonly LibraryRow[], assets: Assets): string | null {
  const view = boardView(row.doc, row.title);
  if (!view) return null;
  const category = it.library.categories[row.category];
  const more = all.filter((r) => r.category === row.category && r.slug !== row.slug).slice(0, 6);
  return renderDocument(
    {
      title: it.library.itemTitle(row.title),
      description: row.summary,
      path: libraryPath(row.slug),
      ogType: "article",
      image: { path: ogImagePath(row.slug), alt: it.og.boardAlt(row.title) },
      jsonLd: [
        {
          "@context": "https://schema.org",
          "@type": "LearningResource",
          name: row.title,
          description: row.summary,
          url: absolute(libraryPath(row.slug)),
          image: absolute(previewPath(row.slug)),
          inLanguage: "it",
          learningResourceType: "esercizio",
          about: category,
          dateModified: row.updated_at,
          isAccessibleForFree: true,
          isPartOf: { "@type": "CollectionPage", url: absolute("/libreria") },
        },
      ],
    },
    <article className="board-page">
      <p className="eyebrow">
        <a href={`/libreria#${row.category}`}>{category}</a>
      </p>
      <h1>{row.title}</h1>
      <p className="lead">{row.summary}</p>
      <BoardFrame view={view} id="board-doc" />
      <p className="actions">
        <a className="button primary" href={appCopyUrl(row.slug)}>
          {it.library.open}
        </a>
        <span className="muted">{it.library.openNote}</span>
      </p>
      {more.length > 0 && (
        <section aria-labelledby="altri">
          <h2 id="altri">{it.library.more(category)}</h2>
          <ul className="cards">
            {more.map((r) => (
              <ItemCard key={r.slug} row={r} />
            ))}
          </ul>
        </section>
      )}
      <p>
        <a href="/libreria">{it.library.back}</a>
      </p>
    </article>,
    assets,
    { scripts: [assets.player] },
  );
}

/** The first frame of an exercise as an image (list thumbnails, `image` of the JSON-LD); `null` = 404. */
export function libraryPreview(row: LibraryRow): string | null {
  return boardView(row.doc, row.title)?.svg ?? null;
}
