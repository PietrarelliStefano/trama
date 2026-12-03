/** Thin React wrappers around the Web Components. */
import type { BoardDoc } from "@trama/board-core";
import { defineBoardEditor, type BoardChangeDetail, type BoardEditorElement } from "@trama/board-editor";
import { defineBoardPlayer, type BoardPlayerElement } from "@trama/board-player";
import { forwardRef, useEffect, useImperativeHandle, useRef } from "react";

defineBoardEditor();
defineBoardPlayer();

export const EditorHost = forwardRef<
  BoardEditorElement | null,
  {
    doc: BoardDoc;
    onChange: (doc: BoardDoc) => void;
    /** The page shows the title itself (the board page's top bar): the editor hides its own. */
    hideTitle?: boolean;
  }
>(function EditorHost({ doc, onChange, hideTitle = false }, outer) {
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
  useEffect(() => {
    ref.current!.toggleAttribute("hide-title", hideTitle);
  }, [hideTitle]);
  return <trama-board-editor ref={ref} class="editor" />;
});

export const PlayerHost = forwardRef<
  BoardPlayerElement | null,
  { doc: BoardDoc; autoplay?: boolean; fill?: boolean; large?: boolean }
>(function PlayerHost({ doc, autoplay = true, fill = false, large = false }, outer) {
  const ref = useRef<BoardPlayerElement>(null);
  useImperativeHandle(outer, () => ref.current!);
  useEffect(() => {
    ref.current!.doc = doc;
  }, [doc]);
  return (
    <trama-board-player
      ref={ref}
      class="player"
      {...(autoplay ? { autoplay: "" } : {})}
      {...(fill ? { fill: "" } : {})}
      {...(large ? { size: "large" } : {})}
    />
  );
});

type Custom<T> = React.DetailedHTMLProps<React.HTMLAttributes<T>, T> & { class?: string };
declare module "react" {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace JSX {
    interface IntrinsicElements {
      "trama-board-editor": Custom<BoardEditorElement>;
      "trama-board-player": Custom<BoardPlayerElement> & { autoplay?: string; fill?: string; size?: string };
    }
  }
}
