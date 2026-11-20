/** The bar of the suite: the sections (modules) of the one app, and the account. */
import { it } from "./it";
import { useSession } from "./session";

export type Section = "boards" | "team";

export function SuiteNav({ current }: { current: Section }) {
  const session = useSession();
  const link = (section: Section, hash: string, label: string) => (
    <a href={hash} className={current === section ? "on" : ""} aria-current={current === section ? "page" : undefined}>
      {label}
    </a>
  );
  return (
    <nav className="suite-nav" aria-label={it.nav.label}>
      <span className="suite-mark">{it.suite}</span>
      {link("boards", "#/", it.nav.boards)}
      {link("team", "#/squadra", it.nav.team)}
      <span className="grow" />
      {session.user && (
        <button className="ghost" onClick={() => void session.signOut()}>
          {it.signOut}
        </button>
      )}
    </nav>
  );
}
