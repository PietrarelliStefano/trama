/** A shared board (`#/lavagna/<slug>`, §9.1): readable without an account, played and presentable, never editable. */
import type { SharedBoard } from "@trama/board-store";
import { useEffect, useState } from "react";
import { it } from "../../it";
import { sharedStore } from "../../store";
import { PlayerHost } from "./hosts";
import { Presentation } from "./Presentation";

export default function SharedBoardPage({ slug }: { slug: string }) {
  const [board, setBoard] = useState<SharedBoard | null | undefined>(undefined);
  const [presenting, setPresenting] = useState(false);

  useEffect(() => {
    let live = true;
    sharedStore.getShared(slug).then(
      (b) => live && setBoard(b),
      () => live && setBoard(null),
    );
    return () => {
      live = false;
    };
  }, [slug]);

  useEffect(() => {
    if (board) document.title = `${board.title} · Trama Board`;
  }, [board]);

  if (board === undefined) return <p className="pad muted">{it.loading}</p>;
  if (board === null)
    return (
      <main className="shared-board pad">
        <p role="alert">{it.sharedMissing}</p>
      </main>
    );
  return (
    <main className="shared-board pad stack">
      <header className="row spread">
        <h1>{board.title}</h1>
        <button className="primary" onClick={() => setPresenting(true)}>
          {it.present}
        </button>
      </header>
      <PlayerHost doc={board.doc} />
      <p className="muted small">{it.sharedBy}</p>
      {presenting && <Presentation doc={board.doc} onClose={() => setPresenting(false)} />}
    </main>
  );
}
