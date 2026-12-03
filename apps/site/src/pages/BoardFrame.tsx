/**
 * A board on a page: the SVG of the first frame, replaced by `<trama-board-player>` once the script runs.
 * `loop`: the home's action, playing on its own without controls (BOARDMIND_PROGETTAZIONE §16.4).
 */
import { it } from "../it";
import type { BoardView } from "../board";
import { scriptJson } from "../html";

export function BoardFrame({
  view,
  id,
  loop = false,
  label,
}: {
  view: BoardView;
  id: string;
  loop?: boolean;
  label?: string;
}) {
  return (
    <figure className={loop ? "board-frame loop" : "board-frame"} data-board={id} data-loop={loop ? "" : undefined}>
      <div className="board-preview" dangerouslySetInnerHTML={{ __html: view.svg }} />
      <script type="application/json" id={id} dangerouslySetInnerHTML={{ __html: scriptJson(view.doc) }} />
      <figcaption>{loop ? label : `${it.board.phases(view.phases)} · ${it.board.seconds(view.seconds)}`}</figcaption>
      {!loop && (
        <noscript>
          <p>{it.board.noScript}</p>
        </noscript>
      )}
    </figure>
  );
}
