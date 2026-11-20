/**
 * The bar of the suite, on two levels (Stefano, 21/11: «una sezione per prodotto, non tante schede insieme»):
 * the products the organisation has (Board, Train, Squad; Squad also holds the team's core: squad list,
 * calendar, staff), then the tabs of the open product. Expired products stay, marked read-only.
 */
import type { Module } from "@mind/plans";
import { useEffect, useState } from "react";
import { it } from "./it";
import { useCoreActive, useEntitlement, useRights } from "./rights";
import { useSession } from "./session";

/** board, train, squad, match, or the core page (shown inside Squad). */
export type Section = "board" | "train" | "squad" | "match" | "team";

type Product = "board" | "train" | "squad";

interface Tab {
  href: string;
  label: string;
  /** Also active for these hashes (prefixes). */
  match?: RegExp;
}

const n = it.nav;

/** Tabs of each product, in order; the first is where the product opens. */
function tabsOf(product: Product, squadRight: boolean): Tab[] {
  if (product === "board") return [{ href: "#/", label: n.boards, match: /^#\/(b\/.*)?$/ }];
  if (product === "train")
    return [
      { href: "#/settimana", label: n.train.week, match: /^#\/settimana(\/(campo|stampa)\/.*)?$/ },
      { href: "#/settimana/stagione", label: n.train.season },
      { href: "#/settimana/modello", label: n.train.model },
      { href: "#/settimana/metodo", label: n.train.method },
      { href: "#/settimana/giocatori", label: n.train.players },
      { href: "#/settimana/libreria", label: n.train.library },
    ];
  return [
    ...(squadRight
      ? [
          { href: "#/partite", label: n.squad.matches, match: /^#\/partite(\/stampa\/.*)?$/ },
          { href: "#/partite/classifica", label: n.squad.standings },
          { href: "#/partite/squalifiche", label: n.squad.suspensions },
        ]
      : []),
    { href: "#/squadra", label: n.squad.roster, match: /^#\/squadra$/ },
    { href: "#/squadra/calendario", label: n.squad.calendar },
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
  const { entitlements } = useRights();
  const coreActive = useCoreActive();
  const squad = useEntitlement("squad");
  const hash = useHash() || "#/";
  const product: Product = current === "team" || current === "match" ? "squad" : current;
  const right = (m: Module) => entitlements.find((x) => x.module === m);
  const products: { id: Product; label: string; href: string; readOnly: boolean }[] = [];
  const board = right("board");
  if (board) products.push({ id: "board", label: n.products.board, href: "#/", readOnly: !board.active });
  const train = right("train");
  if (train) products.push({ id: "train", label: n.products.train, href: "#/settimana", readOnly: !train.active });
  const squadE = right("squad");
  if (squadE || coreActive)
    products.push({
      id: "squad",
      label: n.products.squad,
      href: squadE ? "#/partite" : "#/squadra",
      readOnly: !!squadE && !squadE.active,
    });
  const tabs = tabsOf(product, squad.known);
  const path = hash.replace(/\?.*$/, "");
  const activeTab = tabs.find((x) => (x.match ? x.match.test(path) : path === x.href || path.startsWith(`${x.href}/`)));
  return (
    <nav className="suite-nav" aria-label={n.label}>
      <div className="suite-row">
        <a className="suite-mark" href="#/">
          {it.suite}
        </a>
        {products.map((p) => (
          <a
            key={p.id}
            href={p.href}
            className={`suite-product${product === p.id ? " on" : ""}`}
            aria-current={product === p.id ? "page" : undefined}
          >
            {p.label}
            {p.readOnly && <span className="tag">{n.readOnly}</span>}
          </a>
        ))}
        <span className="grow" />
        {session.user && (
          <button className="ghost" onClick={() => void session.signOut()}>
            {it.signOut}
          </button>
        )}
      </div>
      {tabs.length > 1 && (
        <div className="suite-tabs modes" role="tablist" aria-label={n.tabsOf(n.products[product])}>
          {tabs.map((x) => (
            <a
              key={x.href}
              role="tab"
              href={x.href}
              aria-selected={activeTab === x}
              className={activeTab === x ? "on" : ""}
            >
              {x.label}
            </a>
          ))}
        </div>
      )}
    </nav>
  );
}
