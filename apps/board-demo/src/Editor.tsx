import type { BoardDoc } from "@trama/board-core";
import { defineBoardEditor, type BoardChangeDetail, type BoardEditorElement } from "@trama/board-editor";
import { useEffect, useRef } from "react";

defineBoardEditor();

/** Thin React wrapper around <trama-board-editor> (the pattern MatchMind will use too). */
export function Editor({ doc, onChange }: { doc: BoardDoc; onChange: (doc: BoardDoc) => void }) {
  const ref = useRef<BoardEditorElement>(null);
  const last = useRef<BoardDoc | null>(null);

  useEffect(() => {
    const el = ref.current!;
    // Only load documents coming from outside: the editor's own changes keep its history.
    if (doc !== last.current) {
      el.doc = doc;
      last.current = doc;
    }
  }, [doc]);

  useEffect(() => {
    const el = ref.current!;
    const handler = (e: Event) => {
      const next = (e as CustomEvent<BoardChangeDetail>).detail.doc;
      last.current = next;
      onChange(next);
    };
    el.addEventListener("change", handler);
    return () => el.removeEventListener("change", handler);
  }, [onChange]);

  return <trama-board-editor ref={ref} class="editor-host" />;
}

declare module "react" {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace JSX {
    interface IntrinsicElements {
      "trama-board-editor": React.DetailedHTMLProps<React.HTMLAttributes<BoardEditorElement>, BoardEditorElement> & {
        class?: string;
      };
    }
  }
}
