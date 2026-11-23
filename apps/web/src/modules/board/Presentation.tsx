/**
 * Presentation mode (v0.2): the board full screen, one phase at a time with the arrows (the player's
 * `step`), for the team talk. Esc (the browser's) or the button closes it. With a collection (`docs`, the boards
 * of a folder) Pag↓ / Pag↑ or the buttons go to the next or previous board.
 */
import type { BoardDoc } from "@trama/board-core";
import type { BoardPlayerElement } from "@trama/board-player";
import { useEffect, useRef, useState } from "react";
import { it } from "../../it";
import { PlayerHost } from "./hosts";

export function Presentation({
  doc: single,
  docs,
  onClose,
}: {
  doc?: BoardDoc;
  /** A collection, shown in this order. */
  docs?: readonly BoardDoc[];
  onClose: () => void;
}) {
  const list = docs ?? (single ? [single] : []);
  const [at, setAt] = useState(0);
  const doc = list[Math.min(at, list.length - 1)]!;
  const many = list.length > 1;
  const go = useRef((d: number) => setAt((i) => Math.max(0, Math.min(list.length - 1, i + d))));
  go.current = (d: number) => setAt((i) => Math.max(0, Math.min(list.length - 1, i + d)));
  const box = useRef<HTMLDivElement>(null);
  const player = useRef<BoardPlayerElement | null>(null);
  const close = useRef(onClose);
  close.current = onClose;

  useEffect(() => {
    const el = box.current!;
    // Full screen where the browser allows it; otherwise the overlay alone covers the page.
    el.requestFullscreen?.().catch(() => undefined);
    player.current?.focus();
    const onChange = () => {
      if (!document.fullscreenElement) close.current();
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !document.fullscreenElement) close.current();
      if (e.key === "PageDown") go.current(1);
      if (e.key === "PageUp") go.current(-1);
    };
    document.addEventListener("fullscreenchange", onChange);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("fullscreenchange", onChange);
      document.removeEventListener("keydown", onKey);
      if (document.fullscreenElement === el) document.exitFullscreen().catch(() => undefined);
    };
  }, []);
  useEffect(() => {
    player.current?.focus();
  }, [at]);

  return (
    <div ref={box} className="presentation" role="dialog" aria-modal="true" aria-label={`${it.present}: ${doc.title}`}>
      <PlayerHost ref={player} doc={doc} autoplay={false} fill />
      <div className="presentation-bar">
        {many && (
          <>
            <button className="ghost" disabled={at === 0} onClick={() => go.current(-1)}>
              ‹ {it.presentPrevBoard}
            </button>
            <span className="small" aria-live="polite">
              {it.presentBoardOf(at + 1, list.length, doc.title || it.boardPdf.untitled)}
            </span>
            <button className="ghost" disabled={at === list.length - 1} onClick={() => go.current(1)}>
              {it.presentNextBoard} ›
            </button>
          </>
        )}
        <span className="muted small">{many ? it.presentHintMany : it.presentHint}</span>
        <button className="ghost" onClick={onClose}>
          {it.presentExit}
        </button>
      </div>
    </div>
  );
}
