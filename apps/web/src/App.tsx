import type { Module } from "@trama/plans";
import { lazy, Suspense, useEffect, useState, type ReactNode } from "react";
import { it } from "./it";
import { Login } from "./Login";
import { AcceptInvite } from "./team/Staff";
import { moduleOfRoute, type ModuleEntry } from "./modules/registry";
import { RightsProvider, useAi, useEntitlement, useRights } from "./rights";
import { sellingOn } from "./billing/paddle";
import { SessionProvider, useSession } from "./session";
import { CommandHost } from "./shell/commands";
import { SuiteNav } from "./SuiteNav";
import { ToastProvider } from "@trama/ui";
import { TeamPage, type TeamTab } from "./team/TeamPage";
import { TeamProvider, useTeam } from "./team/team";
import { BetaProvider, CrashBoundary } from "./beta/beta";
import { AcceptPlayerInvite } from "./players/AcceptPlayerInvite";
import { players } from "./store";
import { TermsGate } from "./terms/TermsGate";
import { AccessGate } from "./beta/AccessGate";

const TodayPage = lazy(() => import("./today/TodayPage"));
const Assistant = lazy(() => import("./modules/train/ai/Assistant"));
const AdminPage = lazy(() => import("./modules/admin/AdminPage"));
const PlansPage = lazy(() => import("./billing/PlansPage"));
const ClubPage = lazy(() => import("./club/ClubPage"));
const BoardPage = lazy(() => import("./modules/board/BoardPage").then((m) => ({ default: m.BoardPage })));
const LibraryCopyPage = lazy(() =>
  import("./modules/board/LibraryCopyPage").then((m) => ({ default: m.LibraryCopyPage })),
);

type Route =
  | { page: "board"; board: string }
  | { page: "exercise"; slug: string }
  | { page: "team"; tab: TeamTab; player?: string }
  | { page: "today" }
  | { page: "admin" }
  | { page: "plans" }
  | { page: "club" }
  | { page: "module"; entry: ModuleEntry }
  | { page: "unknown" };

/**
 * Routes of the one app (hash routing: works from any static host): `#/` the boards, `#/b/<id>` one
 * board, `#/esercizio/<slug>` an exercise of the site's library, `#/squadra` and `#/squadra/calendario` the core, `#/<route>` the other modules.
 */
function useRoute(): Route {
  const read = (): Route => {
    const h = location.hash;
    const m = /^#\/b\/([^/?#]+)/.exec(h);
    if (m) return { page: "board", board: decodeURIComponent(m[1]!) };
    // An exercise of the site's public library, to copy into the user's boards (docs/PIANO_SITO.md S7).
    const exercise = /^#\/esercizio\/([a-z0-9-]+)\/?$/.exec(h);
    if (exercise) return { page: "exercise", slug: exercise[1]! };
    if (h.startsWith("#/oggi")) return { page: "today" };
    if (/^#\/admin(\/|$)/.test(h)) return { page: "admin" };
    if (/^#\/piani\/?$/.test(h)) return { page: "plans" };
    if (/^#\/societa\/?$/.test(h)) return { page: "club" };
    const card = /^#\/(?:squadra\/giocatore|settimana\/giocatori)\/([\w-]+)$/.exec(h);
    if (card) return { page: "team", tab: "player", player: card[1]! };
    if (/^#\/settimana\/giocatori\/?$/.test(h)) return { page: "team", tab: "roster" };
    if (h.startsWith("#/squadra"))
      return {
        page: "team",
        tab: h.startsWith("#/squadra/calendario") ? "calendar" : h.startsWith("#/squadra/staff") ? "staff" : "roster",
      };
    const entry = moduleOfRoute(h);
    return entry ? { page: "module", entry } : { page: "unknown" };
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

const Loading = () => <p className="muted pad">{it.modules.loading}</p>;

/** A module the organisation has no right on: a short explanation instead of the page. */
function ModuleOff({ module }: { module: Module }) {
  return (
    <div className="home">
      <SuiteNav current={module} />
      <section className="panel stack narrow" role="status">
        <h2>{it.modules.offTitle}</h2>
        <p>{it.modules.off(it.modules.names[module])}</p>
        <p className="muted">{it.modules.offHint}</p>
        <p>
          <a href="#/">{it.modules.backHome}</a>
        </p>
      </section>
    </div>
  );
}

function PlansOff() {
  return (
    <div className="home">
      <SuiteNav current="team" />
      <section className="panel stack narrow" role="status">
        <h2>{it.modules.offTitle}</h2>
        <p className="muted">{it.modules.offHint}</p>
        <p>
          <a href="#/">{it.modules.backHome}</a>
        </p>
      </section>
    </div>
  );
}

/** Opens a module's page only when the organisation has (or had) a right on it. */
function ModuleGate({ module, children }: { module: Module; children: ReactNode }) {
  const { loading } = useRights();
  const right = useEntitlement(module);
  if (loading) return <Loading />;
  if (!right.known) return <ModuleOff module={module} />;
  return (
    <>
      {!right.active && (
        <p className="notice" role="status">
          {it.modules.readOnly(it.modules.names[module])}
        </p>
      )}
      <Suspense fallback={<Loading />}>{children}</Suspense>
    </>
  );
}

function Pages() {
  const route = useRoute();
  if (route.page === "team") return <TeamPage tab={route.tab} {...(route.player ? { player: route.player } : {})} />;
  if (route.page === "admin")
    return (
      <Suspense fallback={<Loading />}>
        <AdminPage />
      </Suspense>
    );
  // The plans exist only while selling is on (docs/PIANO_VENDITA.md V5); otherwise the page is off like a module.
  if (route.page === "plans")
    return sellingOn() ? (
      <Suspense fallback={<Loading />}>
        <PlansPage />
      </Suspense>
    ) : (
      <PlansOff />
    );
  if (route.page === "club")
    return (
      <Suspense fallback={<Loading />}>
        <ClubPage />
      </Suspense>
    );
  if (route.page === "today")
    return (
      <Suspense fallback={<Loading />}>
        <TodayPage />
      </Suspense>
    );
  if (route.page === "exercise")
    return (
      <ModuleGate module="board">
        <Suspense fallback={<Loading />}>
          <LibraryCopyPage slug={route.slug} />
        </Suspense>
      </ModuleGate>
    );
  if (route.page === "board")
    return (
      <ModuleGate module="board">
        <BoardPage key={route.board} id={route.board} />
      </ModuleGate>
    );
  const entry = route.page === "module" ? route.entry : moduleOfRoute("#/")!;
  const Page = entry.page;
  return (
    <ModuleGate module={entry.module}>
      <Page />
    </ModuleGate>
  );
}

/**
 * The assistant of Train, on every page of the suite (as TrainMind's button): its conversation lives in the app,
 * so moving between pages keeps it. Not on the pages made for printing or the field.
 */
function AssistantHost() {
  const { team } = useTeam();
  const train = useEntitlement("train");
  const ai = useAi();
  const [hash, setHash] = useState(location.hash);
  useEffect(() => {
    const on = () => setHash(location.hash);
    addEventListener("hashchange", on);
    return () => removeEventListener("hashchange", on);
  }, []);
  if (!team || !train.active || !ai.train || /^#\/settimana\/(stampa|campo)\//.test(hash)) return null;
  return (
    <Suspense fallback={null}>
      <Assistant team={team} />
    </Suspense>
  );
}

/** With accounts, nothing but the sign-in page until the account is known; without, the local archive. */
const SharedPage = lazy(() => import("./modules/train/SharedPage"));
const SharedBoardPage = lazy(() => import("./modules/board/SharedBoardPage"));
const PlayerApp = lazy(() => import("./players/PlayerApp").then((m) => ({ default: m.PlayerApp })));

const PLAYER_INVITE = "trama.playerInvite";
const stored = (key: string): string | null => {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
};
const forget = (key: string) => {
  try {
    localStorage.removeItem(key);
  } catch {
    // Nothing stored.
  }
};

/**
 * Signed in with no page asked for: players and guardians who are not staff anywhere open their app (docs/PIANO_GIOCATORI.md
 * §3.3), everyone else «Oggi». Decided before the team provider, which would create a personal organisation.
 */
function Home() {
  useEffect(() => {
    let alive = true;
    void Promise.all([players.myPlayers(), players.staffSomewhere()])
      .then(([mine, staff]) => (mine.length > 0 && !staff ? "#/io" : "#/oggi"))
      .catch(() => "#/oggi")
      .then((to) => alive && location.replace(to));
    return () => {
      alive = false;
    };
  }, []);
  return <Loading />;
}

function Gate() {
  const { accounts, user, loading } = useSession();
  const [hash, setHash] = useState(location.hash);
  useEffect(() => {
    const on = () => setHash(location.hash);
    addEventListener("hashchange", on);
    return () => removeEventListener("hashchange", on);
  }, []);
  // A shared link (Train F5) opens without an account.
  const shared = /^#\/condivisa\/([\w-]+)/.exec(hash)?.[1];
  if (shared)
    return (
      <Suspense fallback={<Loading />}>
        <SharedPage slug={shared} />
      </Suspense>
    );
  // A shared board (Trama Board v0.2), also without an account.
  const board = /^#\/lavagna\/([\w-]+)/.exec(hash)?.[1];
  if (board)
    return (
      <Suspense fallback={<Loading />}>
        <SharedBoardPage slug={board} />
      </Suspense>
    );
  if (loading) return <Loading />;
  // An invitation (F11): kept across the sign-in (the Google redirect drops the address), then accepted.
  const invite = /^#\/invito\/([\w-]+)/.exec(hash)?.[1];
  if (invite) {
    try {
      localStorage.setItem("trama.invite", invite);
    } catch {
      // Without storage the link must be opened again after signing in.
    }
  }
  // A player's or guardian's invitation (corsia 6): kept across the sign-in like the staff's.
  const playerInvite = /^#\/giocatore\/([\w-]+)/.exec(hash)?.[1];
  if (playerInvite) {
    try {
      localStorage.setItem(PLAYER_INVITE, playerInvite);
    } catch {
      // Without storage the link must be opened again after signing in.
    }
  }
  if (accounts && !user) return <Login />;
  const pendingPlayer = accounts ? stored(PLAYER_INVITE) : null;
  if (pendingPlayer)
    return (
      <AcceptPlayerInvite
        slug={pendingPlayer}
        onDone={(accepted) => {
          forget(PLAYER_INVITE);
          location.hash = accepted ? "#/io" : "#/oggi";
          setHash(location.hash);
        }}
      />
    );
  // The player's app, outside the suite's shell.
  if (accounts && user && /^#\/io(\/|$)/.test(hash))
    return (
      <Suspense fallback={<Loading />}>
        <PlayerApp />
      </Suspense>
    );
  // Signed in with no page asked for: «Oggi», or the player's app for players and guardians (before the terms: players have
  // their own consents).
  if (accounts && user && (hash === "" || hash === "#")) return <Home />;
  // Everything below is the staff's suite: only for admitted accounts (invite-only beta, docs/BETA_INVITO.md), then only
  // after the beta's terms (docs/PIANO_BETA_PUBBLICA.md, block 1).
  return (
    <AccessGate>
      <TermsGate>
        <Suite setHash={setHash} />
      </TermsGate>
    </AccessGate>
  );
}

/** The staff's suite, behind the terms: a pending staff invitation, then the pages. */
function Suite({ setHash }: { setHash: (h: string) => void }) {
  let pendingInvite: string | null = null;
  try {
    pendingInvite = localStorage.getItem("trama.invite");
  } catch {
    pendingInvite = null;
  }
  if (pendingInvite)
    return (
      <AcceptInvite
        slug={pendingInvite}
        onDone={() => {
          try {
            localStorage.removeItem("trama.invite");
          } catch {
            // Nothing stored.
          }
          // The team provider mounts again and reads the teams with the new membership.
          location.hash = "#/squadra/staff";
          setHash("#/squadra/staff");
        }}
      />
    );
  return (
    <TeamProvider>
      <RightsProvider>
        {/* One place for «Salvato» and the like (plan 2.0, T4), ⌘K on every page. */}
        <ToastProvider>
          {/* The beta (docs/BETA_ADMIN.md §8): notice, «Segnala», measuring and the errors of the app. */}
          <BetaProvider>
            <CrashBoundary>
              <Pages />
              <AssistantHost />
              <CommandHost />
            </CrashBoundary>
          </BetaProvider>
        </ToastProvider>
      </RightsProvider>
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
