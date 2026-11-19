import { useEffect, useState } from "react";
import { BoardPage } from "./BoardPage";
import { Home } from "./Home";
import { SessionProvider } from "./session";

/** Routes: `#/` the boards, `#/b/<id>` one board (hash routing: works from any static host). */
function useRoute(): { board: string | null } {
  const read = () => {
    const m = /^#\/b\/([^/?#]+)/.exec(location.hash);
    return { board: m ? decodeURIComponent(m[1]!) : null };
  };
  const [route, setRoute] = useState(read);
  useEffect(() => {
    const on = () => setRoute(read());
    addEventListener("hashchange", on);
    return () => removeEventListener("hashchange", on);
  }, []);
  return route;
}

export const openBoard = (id: string) => (location.hash = `#/b/${encodeURIComponent(id)}`);
export const goHome = () => (location.hash = "#/");

export function App() {
  const { board } = useRoute();
  return <SessionProvider>{board ? <BoardPage key={board} id={board} /> : <Home />}</SessionProvider>;
}
