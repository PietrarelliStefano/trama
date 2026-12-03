/** A board on a page: the SVG of the first frame, replaced by `<trama-board-player>` once the script runs. */
import { it } from "../it";
import type { BoardView } from "../board";
import { scriptJson } from "../html";

export function BoardFrame({ view, id }: { view: BoardView; id: string }) {
  return (
    <figure className="board-frame" data-board={id}>
      <div className="board-preview" dangerouslySetInnerHTML={{ __html: view.svg }} />
      <script type="application/json" id={id} dangerouslySetInnerHTML={{ __html: scriptJson(view.doc) }} />
      <figcaption>
        {it.board.phases(view.phases)} · {it.board.seconds(view.seconds)}
      </figcaption>
      <noscript>
        <p>{it.board.noScript}</p>
      </noscript>
    </figure>
  );
}
