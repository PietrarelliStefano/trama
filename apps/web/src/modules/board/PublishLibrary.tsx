/**
 * «Libreria pubblica» in the board's bar, for the admin only (docs/PIANO_SITO.md §5.1, S7): publishes a copy of this
 * board on the site, or takes an exercise out. The database checks the admin and the owner (`library_publish`), and
 * strips photos and names from the copy; the form only spares a round trip for the obvious mistakes.
 */
import type { SupabaseClient } from "@supabase/supabase-js";
import { Select, useConfirm } from "@trama/ui";
import { useState } from "react";
import { it } from "../../it";
import {
  LIBRARY_CATEGORIES,
  LIBRARY_LIMITS,
  libraryPageUrl,
  publishBoard,
  publishProblem,
  slugify,
  unpublishBoard,
  type LibraryCategory,
} from "./library";

const t = it.publicLibrary;

export function PublishLibrary({
  db,
  boardId,
  title: boardTitle,
  flush,
}: {
  db: SupabaseClient;
  boardId: string;
  title: string;
  flush: () => Promise<void>;
}) {
  const [title, setTitle] = useState(boardTitle);
  const [slug, setSlug] = useState(() => slugify(boardTitle));
  const [summary, setSummary] = useState("");
  const [category, setCategory] = useState<LibraryCategory>("possesso");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState<"published" | "unpublished" | null>(null);
  const [ask, confirmDialog] = useConfirm();

  const run = async (fn: () => Promise<void>, outcome: "published" | "unpublished") => {
    setError("");
    setDone(null);
    setBusy(true);
    try {
      await fn();
      setDone(outcome);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const publish = () => {
    const problem = publishProblem({ slug, title, summary, category }, t.errors);
    if (problem) return setError(problem);
    void run(async () => {
      // The library copies what is stored: write the latest edit first.
      await flush();
      await publishBoard(db, { board: boardId, slug, title, summary, category });
    }, "published");
  };

  const unpublish = async () => {
    if (!(await ask(t.unpublishConfirm(slug), { danger: true }))) return;
    void run(() => unpublishBoard(db, slug), "unpublished");
  };

  return (
    <details className="share" name="board-menu">
      <summary>{t.publish}</summary>
      <div className="menu">
        <p className="muted small">{t.publishNote}</p>
        <label className="field">
          <span>{t.title}</span>
          <input value={title} maxLength={LIBRARY_LIMITS.title} onChange={(e) => setTitle(e.target.value)} />
        </label>
        <label className="field">
          <span>{t.slug}</span>
          <input
            value={slug}
            maxLength={LIBRARY_LIMITS.slug}
            spellCheck={false}
            onChange={(e) => setSlug(e.target.value.toLowerCase())}
          />
          <small className="muted">{t.slugHint(libraryPageUrl(slug))}</small>
        </label>
        <label className="field">
          <span>{t.summary}</span>
          <textarea
            value={summary}
            rows={3}
            maxLength={LIBRARY_LIMITS.summary}
            onChange={(e) => setSummary(e.target.value)}
          />
          <small className="muted">{t.summaryHint}</small>
        </label>
        <label className="field">
          <span>{t.category}</span>
          <Select
            value={category}
            onChange={(e) => setCategory(e.target.value as LibraryCategory)}
            options={LIBRARY_CATEGORIES.map((c) => ({ value: c, label: t.categories[c] }))}
          />
        </label>
        <button onClick={publish} disabled={busy}>
          {t.publishAction}
        </button>
        <button className="ghost danger" onClick={() => void unpublish()} disabled={busy || !slug}>
          {t.unpublish}
        </button>
        {done && (
          <p className="muted small" role="status">
            {done === "published" ? t.published : t.unpublished}{" "}
            {done === "published" && (
              <a href={libraryPageUrl(slug)} target="_blank" rel="noreferrer">
                {t.open}
              </a>
            )}
          </p>
        )}
        {error && (
          <p className="error" role="alert">
            {error}
          </p>
        )}
      </div>
      {confirmDialog}
    </details>
  );
}
