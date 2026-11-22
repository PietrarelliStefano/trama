/**
 * Presentation mode (v0.2): the board full screen, one phase at a time with the arrows (the player's
 * `step`), for the team talk. Esc (the browser's) or the button closes it.
 */
import type { BoardDoc } from "@trama/board-core";
import type { BoardPlayerElement } from "@trama/board-player";
import { useEffect, useRef } from "react";
import { it } from "../../it";
import { PlayerHost } from "./hosts";

export function Presentation({ doc, onClose }: { doc: BoardDoc; onClose: () => void }) {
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
    };
    document.addEventListener("fullscreenchange", onChange);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("fullscreenchange", onChange);
      document.removeEventListener("keydown", onKey);
      if (document.fullscreenElement === el) document.exitFullscreen().catch(() => undefined);
    };
  }, []);

  return (
    <div ref={box} className="presentation" role="dialog" aria-modal="true" aria-label={`${it.present}: ${doc.title}`}>
      <PlayerHost ref={player} doc={doc} autoplay={false} fill />
      <div className="presentation-bar">
        <span className="muted small">{it.presentHint}</span>
        <button className="ghost" onClick={onClose}>
          {it.presentExit}
        </button>
      </div>
    </div>
  );
}
