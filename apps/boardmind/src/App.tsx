import { useEffect, useState } from "react";
import { BoardPage } from "./BoardPage";
import { Home } from "./Home";
import { it } from "./it";
import { Login } from "./Login";
import { SessionProvider, useSession } from "./session";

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

/** With accounts, nothing but the sign-in page until the account is known; without, the local archive. */
function Gate() {
  const { board } = useRoute();
  const { accounts, user, loading } = useSession();
  if (loading) return <p className="muted pad">{it.loading}</p>;
  if (accounts && !user) return <Login />;
  return board ? <BoardPage key={board} id={board} /> : <Home />;
}

export function App() {
  return (
    <SessionProvider>
      <Gate />
    </SessionProvider>
  );
}
