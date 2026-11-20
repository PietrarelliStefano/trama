import { useEffect, useState } from "react";
import { BoardPage } from "./BoardPage";
import { Home } from "./Home";
import { it } from "./it";
import { Login } from "./Login";
import { SessionProvider, useSession } from "./session";
import { TeamPage, type TeamTab } from "./team/TeamPage";
import { TeamProvider } from "./team/team";

type Route = { page: "boards" } | { page: "board"; board: string } | { page: "team"; tab: TeamTab };

/**
 * Routes of the one app (hash routing: works from any static host): `#/` the boards, `#/b/<id>` one
 * board, `#/squadra` the squad, `#/squadra/calendario` the calendar.
 */
function useRoute(): Route {
  const read = (): Route => {
    const h = location.hash;
    const m = /^#\/b\/([^/?#]+)/.exec(h);
    if (m) return { page: "board", board: decodeURIComponent(m[1]!) };
    if (h.startsWith("#/squadra"))
      return { page: "team", tab: h.startsWith("#/squadra/calendario") ? "calendar" : "roster" };
    return { page: "boards" };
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
  const route = useRoute();
  const { accounts, user, loading } = useSession();
  if (loading) return <p className="muted pad">{it.loading}</p>;
  if (accounts && !user) return <Login />;
  return (
    <TeamProvider>
      {route.page === "board" ? (
        <BoardPage key={route.board} id={route.board} />
      ) : route.page === "team" ? (
        <TeamPage tab={route.tab} />
      ) : (
        <Home />
      )}
    </TeamProvider>
  );
}

export function App() {
  return (
    <SessionProvider>
      <Gate />
    </SessionProvider>
  );
}
