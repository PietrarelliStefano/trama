/**
 * The suite's navigation (redesign approved by Stefano on 21/11): a rail with «Oggi» (the page shared by the
 * products) and the products the organisation has, each with its logo and colour (docs/BRAND.md §1); under the
 * open product, its sections. On a phone the rail is a bar at the bottom and the sections a strip at the top.
 * Squad also holds the team's core (squad list, calendar, staff). Expired products stay, marked read-only.
 */
import type { Module } from "@mind/plans";
import boardIcon from "@mind/tokens/icons/boardmind-icon-mono.svg?raw";
import squadIcon from "@mind/tokens/icons/squad-icon-mono.svg?raw";
import trainIcon from "@mind/tokens/icons/trainmind-icon-mono.svg?raw";
import markIcon from "@mind/tokens/icons/trama-mark.svg?raw";
import { useEffect, useState } from "react";
import { it } from "./it";
import { useCoreActive, useEntitlement, useRights } from "./rights";
import { useSession } from "./session";
import { useTheme } from "./theme";

/** today, board, train, squad, match, or the core page (shown inside Squad). */
export type Section = "today" | "board" | "train" | "squad" | "match" | "team";

type Product = "today" | "board" | "train" | "squad";

interface Tab {
  href: string;
  label: string;
  /** Also active for these hashes. */
  match?: RegExp;
}

const n = it.nav;

const TODAY_ICON =
  '<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.7"><rect x="3" y="3" width="6" height="8" rx="1.5"/><rect x="11" y="3" width="6" height="5" rx="1.5"/><rect x="3" y="13" width="6" height="4" rx="1.5"/><rect x="11" y="10" width="6" height="7" rx="1.5"/></svg>';
const ICONS: Record<Product, string> = { today: TODAY_ICON, train: trainIcon, squad: squadIcon, board: boardIcon };

/** Sections of each product, in order; the first is where the product opens. */
function tabsOf(product: Product, squadRight: boolean): Tab[] {
  if (product === "today") return [];
  if (product === "board") return [{ href: "#/", label: n.boards, match: /^#\/(b\/.*)?$/ }];
  if (product === "train")
    return [
      { href: "#/settimana", label: n.train.week, match: /^#\/settimana(\/(campo|stampa)\/.*)?$/ },
      { href: "#/settimana/stagione", label: n.train.season },
      { href: "#/settimana/metodo", label: n.train.method, match: /^#\/settimana\/(metodo|modello)/ },
      { href: "#/settimana/giocatori", label: n.train.players },
      { href: "#/settimana/libreria", label: n.train.library },
    ];
  return [
    ...(squadRight ? [{ href: "#/partite", label: n.squad.matches, match: /^#\/partite(\/stampa\/.*)?$/ }] : []),
    { href: "#/squadra/calendario", label: n.squad.calendar },
    { href: "#/squadra", label: n.squad.roster, match: /^#\/squadra$/ },
    ...(squadRight
      ? [
          { href: "#/partite/classifica", label: n.squad.standings },
          { href: "#/partite/squalifiche", label: n.squad.suspensions },
        ]
      : []),
    { href: "#/squadra/staff", label: n.squad.staff },
  ];
}

function useHash() {
  const [hash, setHash] = useState(location.hash);
  useEffect(() => {
    const on = () => setHash(location.hash);
    addEventListener("hashchange", on);
    return () => removeEventListener("hashchange", on);
  }, []);
  return hash;
}

export function SuiteNav({ current }: { current: Section }) {
  const session = useSession();
  const [theme, setTheme] = useTheme();
  const { entitlements } = useRights();
  const coreActive = useCoreActive();
  const squad = useEntitlement("squad");
  const hash = useHash() || "#/";
  const product: Product = current === "team" || current === "match" ? "squad" : current;
  const right = (m: Module) => entitlements.find((x) => x.module === m);
  const products: { id: Product; label: string; hint: string; href: string; readOnly: boolean }[] = [];
  if (coreActive) products.push({ id: "today", label: n.today, hint: n.hints.today, href: "#/oggi", readOnly: false });
  const train = right("train");
  if (train)
    products.push({
      id: "train",
      label: n.products.train,
      hint: n.hints.train,
      href: "#/settimana",
      readOnly: !train.active,
    });
  const squadE = right("squad");
  if (squadE || coreActive)
    products.push({
      id: "squad",
      label: n.products.squad,
      hint: n.hints.squad,
      href: squadE ? "#/partite" : "#/squadra",
      readOnly: !!squadE && !squadE.active,
    });
  const board = right("board");
  if (board)
    products.push({ id: "board", label: n.products.board, hint: n.hints.board, href: "#/", readOnly: !board.active });
  const tabs = tabsOf(product, squad.known);
  const path = hash.replace(/\?.*$/, "");
  const activeTab = tabs.find((x) => (x.match ? x.match.test(path) : path === x.href || path.startsWith(`${x.href}/`)));
  const tabLinks = (extra = "") =>
    tabs.map((x) => (
      <a
        key={x.href}
        role="tab"
        href={x.href}
        aria-selected={activeTab === x}
        className={`${activeTab === x ? "on" : ""}${extra}`}
      >
        {x.label}
      </a>
    ));
  return (
    <>
      <nav className="rail" data-product={product} aria-label={n.label}>
        <a className="rail-mark" href={coreActive ? "#/oggi" : "#/"} aria-label={it.suite}>
          <span className="rail-mark-icon" dangerouslySetInnerHTML={{ __html: markIcon }} />
          <span>{it.suite}</span>
        </a>
        {products.map((p) => (
          <div key={p.id} className="rail-group">
            <a
              href={p.href}
              className={`suite-product${product === p.id ? " on" : ""}`}
              data-product={p.id}
              aria-current={product === p.id ? "page" : undefined}
            >
              <span className="rail-icon" aria-hidden="true" dangerouslySetInnerHTML={{ __html: ICONS[p.id] }} />
              <span className="rail-text">
                <b>{p.label}</b>
                <small>{p.readOnly ? n.readOnly : p.hint}</small>
              </span>
            </a>
            {product === p.id && tabs.length > 1 && (
              <div className="rail-sub" role="tablist" aria-label={n.tabsOf(p.label)}>
                {tabLinks()}
              </div>
            )}
          </div>
        ))}
        <span className="grow" />
        <button
          className="ghost rail-out rail-theme"
          aria-pressed={theme === "light"}
          onClick={() => setTheme(theme === "light" ? "dark" : "light")}
        >
          <span aria-hidden="true">{theme === "light" ? "☾" : "☀"}</span>{" "}
          {theme === "light" ? n.themeDark : n.themeLight}
        </button>
        {session.user && (
          <button className="ghost rail-out" onClick={() => void session.signOut()}>
            {it.signOut}
          </button>
        )}
      </nav>
      {tabs.length > 1 && (
        <div className="suite-strip modes" aria-hidden="true">
          {tabs.map((x) => (
            <a key={x.href} href={x.href} tabIndex={-1} className={activeTab === x ? "on" : ""}>
              {x.label}
            </a>
          ))}
        </div>
      )}
    </>
  );
}
