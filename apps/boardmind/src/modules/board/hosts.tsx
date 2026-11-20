/** Thin React wrappers around the Web Components. */
import type { BoardDoc } from "@mind/board-core";
import { defineBoardEditor, type BoardChangeDetail, type BoardEditorElement } from "@mind/board-editor";
import { defineBoardPlayer, type BoardPlayerElement } from "@mind/board-player";
import { forwardRef, useEffect, useImperativeHandle, useRef } from "react";

defineBoardEditor();
defineBoardPlayer();

export const EditorHost = forwardRef<BoardEditorElement | null, { doc: BoardDoc; onChange: (doc: BoardDoc) => void }>(
  function EditorHost({ doc, onChange }, outer) {
    const ref = useRef<BoardEditorElement>(null);
    const last = useRef<BoardDoc | null>(null);
    useImperativeHandle(outer, () => ref.current!);
    useEffect(() => {
      // Only documents from outside are loaded: the editor's own changes keep its history.
      if (doc !== last.current) {
        ref.current!.doc = doc;
        last.current = doc;
      }
    }, [doc]);
    useEffect(() => {
      const el = ref.current!;
      const on = (e: Event) => {
        last.current = (e as CustomEvent<BoardChangeDetail>).detail.doc;
        onChange(last.current);
      };
      el.addEventListener("change", on);
      return () => el.removeEventListener("change", on);
    }, [onChange]);
    return <mind-board-editor ref={ref} class="editor" />;
  },
);

export const PlayerHost = forwardRef<BoardPlayerElement | null, { doc: BoardDoc; autoplay?: boolean; fill?: boolean }>(
  function PlayerHost({ doc, autoplay = true, fill = false }, outer) {
    const ref = useRef<BoardPlayerElement>(null);
    useImperativeHandle(outer, () => ref.current!);
    useEffect(() => {
      ref.current!.doc = doc;
    }, [doc]);
    return (
      <mind-board-player
        ref={ref}
        class="player"
        {...(autoplay ? { autoplay: "" } : {})}
        {...(fill ? { fill: "" } : {})}
      />
    );
  },
);

type Custom<T> = React.DetailedHTMLProps<React.HTMLAttributes<T>, T> & { class?: string };
declare module "react" {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace JSX {
    interface IntrinsicElements {
      "mind-board-editor": Custom<BoardEditorElement>;
      "mind-board-player": Custom<BoardPlayerElement> & { autoplay?: string; fill?: string };
    }
  }
}
