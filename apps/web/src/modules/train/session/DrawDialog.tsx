/** The drawing of an exercise with the Trama Board editor (also used by the match plan). */
import type { BoardDoc } from "@trama/board-core";
import type { BoardEditorElement } from "@trama/board-editor";
import { useCallback, useRef } from "react";
import { it } from "../../../it";
import { EditorHost } from "../../board/hosts";
import { useDialog } from "./parts";

const s = it.modules.train.sessionEdit;

export function DrawDialog({
  board,
  onSave,
  onClose,
}: {
  board: BoardDoc;
  onSave: (b: BoardDoc) => void;
  onClose: () => void;
}) {
  const ref = useDialog();
  const editor = useRef<BoardEditorElement | null>(null);
  const last = useRef<BoardDoc>(board);
  const onChange = useCallback((b: BoardDoc) => (last.current = b), []);
  return (
    <dialog ref={ref} onClose={onClose} className="full" aria-label={s.draw}>
      <div className="draw">
        <div className="row between">
          <h2>{s.draw}</h2>
          <div className="row">
            <button onClick={() => ref.current?.close()}>{it.cancel}</button>
            <button
              className="primary"
              onClick={() => {
                onSave(last.current);
                ref.current?.close();
              }}
            >
              {s.useDrawing}
            </button>
          </div>
        </div>
        <div className="draw-host">
          <EditorHost ref={editor} doc={board} onChange={onChange} />
        </div>
      </div>
    </dialog>
  );
}
