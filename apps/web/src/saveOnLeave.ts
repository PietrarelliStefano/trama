/**
 * What saves by itself a moment after the last change also saves at once when the page is hidden (another app on the
 * phone), closed or left (plan 2.0: «salvataggio anche alla chiusura della pagina»), as the board does.
 */
import { useEffect, useRef } from "react";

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
