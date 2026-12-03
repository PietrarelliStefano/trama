/**
 * An exercise of the site's public library opened in the app (`#/esercizio/<slug>`, docs/PIANO_SITO.md S7): the
 * site's «Copia nelle mie lavagne» lands here (after the sign-in, which keeps the address). The board plays; one
 * button makes it a board of the user's own, then opens it in the editor.
 */
import { Button } from "@trama/ui";
import { useEffect, useState } from "react";
import { goHome, openBoard } from "../../App";
import { it } from "../../it";
import { useSession } from "../../session";
import { supabase } from "../../store";
import { PlayerHost } from "./hosts";
import { libraryCopy, libraryExercise, type LibraryExercise } from "./library";

const t = it.publicLibrary;

export function LibraryCopyPage({ slug }: { slug: string }) {
  const { store } = useSession();
  const [exercise, setExercise] = useState<LibraryExercise | null | undefined>(undefined);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!supabase) return;
    let live = true;
    libraryExercise(supabase, slug).then(
      (e) => live && setExercise(e),
      (e: Error) => {
        if (!live) return;
        setExercise(null);
        setError(e.message);
      },
    );
    return () => {
      live = false;
    };
  }, [slug]);

  useEffect(() => {
    if (exercise) document.title = `${exercise.title} · Trama Board`;
  }, [exercise]);

  const back = (
    <Button variant="quiet" onClick={goHome}>
      ← {t.back}
    </Button>
  );
  if (!supabase)
    return (
      <main className="shared-board pad stack">
        {back}
        <p role="alert">{t.noAccounts}</p>
      </main>
    );
  if (exercise === undefined) return <p className="pad muted">{it.loading}</p>;
  if (exercise === null)
    return (
      <main className="shared-board pad stack">
        {back}
        <p role="alert">{error || t.missing}</p>
      </main>
    );

  const copy = async () => {
    setError("");
    setBusy(true);
    try {
      const created = await store.createBoard(libraryCopy(exercise));
      openBoard(created.id);
    } catch (e) {
      setError((e as Error).message);
      setBusy(false);
    }
  };

  return (
    <main className="shared-board pad stack">
      {back}
      <p className="muted small">
        {t.copyTitle} · {t.categories[exercise.category]}
      </p>
      <header className="row spread">
        <h1>{exercise.title}</h1>
        <Button variant="primary" onClick={() => void copy()} disabled={busy}>
          {busy ? t.copying : t.copy}
        </Button>
      </header>
      <p>{exercise.summary}</p>
      <PlayerHost doc={exercise.doc} />
      <p className="muted small">{t.copyNote}</p>
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
    </main>
  );
}
