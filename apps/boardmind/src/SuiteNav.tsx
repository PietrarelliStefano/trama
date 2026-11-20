/**
 * The bar of the suite: the modules the organisation has (from its rights), the core (Squadra) when any
 * module is active, and the account. Expired modules stay, marked read-only.
 */
import { it } from "./it";
import { MODULES } from "./modules/registry";
import { useCoreActive, useRights } from "./rights";
import { useSession } from "./session";

/** board, train, squad, match, or the core page. */
export type Section = "board" | "train" | "squad" | "match" | "team";

export function SuiteNav({ current }: { current: Section }) {
  const session = useSession();
  const { entitlements } = useRights();
  const coreActive = useCoreActive();
  const link = (section: Section, route: string, label: string, readOnly = false) => (
    <a
      key={section}
      href={`#/${route}`}
      className={current === section ? "on" : ""}
      aria-current={current === section ? "page" : undefined}
    >
      {label}
      {readOnly && <span className="tag">{it.nav.readOnly}</span>}
    </a>
  );
  return (
    <nav className="suite-nav" aria-label={it.nav.label}>
      <span className="suite-mark">{it.suite}</span>
      {MODULES.map((m) => {
        const e = entitlements.find((x) => x.module === m.module);
        return e ? link(m.module, m.route, m.label, !e.active) : null;
      })}
      {coreActive && link("team", "squadra", it.nav.team)}
      <span className="grow" />
      {session.user && (
        <button className="ghost" onClick={() => void session.signOut()}>
          {it.signOut}
        </button>
      )}
    </nav>
  );
}
