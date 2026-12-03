/**
 * What saves by itself a moment after the last change also saves at once when the page is hidden (another app on the
 * phone), closed or left (plan 2.0: «salvataggio anche alla chiusura della pagina»), as the board does.
 */
import { useEffect, useRef } from "react";
import { savesWaiting } from "./saves";

export function useSaveOnLeave(flush: () => void | Promise<void>): void {
  const latest = useRef(flush);
  latest.current = flush;
  useEffect(() => {
    const now = () => void latest.current();
    const hide = () => document.visibilityState === "hidden" && now();
    document.addEventListener("visibilitychange", hide);
    addEventListener("pagehide", now);
    return () => {
      document.removeEventListener("visibilitychange", hide);
      removeEventListener("pagehide", now);
      now();
    };
  }, []);
}

/**
 * Back on the page (another app on the phone, another tab): `reload` reads again what another device may have saved
 * (docs/PIANO_CRITICITA.md, C2), only while nothing here waits to be saved; pending changes are saved by
 * `useSaveOnLeave` and meet the other version there.
 */
export function useReloadOnReturn(reload: () => void | Promise<void>, pending: boolean): void {
  const latest = useRef({ reload, pending });
  latest.current = { reload, pending };
  useEffect(() => {
    const show = () => {
      if (document.visibilityState !== "visible" || latest.current.pending || savesWaiting()) return;
      Promise.resolve()
        .then(() => latest.current.reload())
        .catch(() => undefined);
    };
    document.addEventListener("visibilitychange", show);
    return () => document.removeEventListener("visibilitychange", show);
  }, []);
}
