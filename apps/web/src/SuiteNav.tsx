/**
 * The suite's rail (plan 2.0, T4; first redesign approved by Stefano on 21/11). At the top the active team,
 * with Rosa, Calendario and Staff under it (decision of 23/11: the team's core belongs to the team, not to
 * Squad); then «Cerca» (⌘K); then «Oggi» and the products the organisation has, each with its logo and
 * colour (docs/BRAND.md §1) and, when open, its sections; at the bottom the assistant, theme and sign-out.
 * On a phone the rail is a bar at the bottom with five items (Oggi, the products, the team) and the
 * sections, «Cerca» and the assistant sit in a strip at the top. Routes never change.
 */
import type { Module } from "@trama/plans";
import boardIcon from "@trama/tokens/icons/board-icon-mono.svg?raw";
import squadIcon from "@trama/tokens/icons/squad-icon-mono.svg?raw";
import trainIcon from "@trama/tokens/icons/train-icon-mono.svg?raw";
import markIcon from "@trama/tokens/icons/trama-mark.svg?raw";
import { LayoutDashboard, LogOut, MessagesSquare, Moon, Search, Sun, Users } from "lucide-react";
import { useEffect, useState, type ReactNode } from "react";
import { it } from "./it";
import { openChat, useChat } from "./modules/train/ai/chatStore";
import { useWeekJob } from "./modules/train/ai/weekJob";
import { useCoreActive, useEntitlement, useRights } from "./rights";
import { useSession } from "./session";
import { openCommands } from "./shell/commands";
import { pageOf, PRODUCT_PAGES, TEAM_PAGES, type PageLink } from "./shell/pages";
import { useTeam } from "./team/team";
import { useTheme } from "./theme";

/** today, board, train, squad, match, or the team's own pages. */
export type Section = "today" | "board" | "train" | "squad" | "match" | "team";

type Product = "today" | "board" | "train" | "squad";

const n = it.nav;
const SVG: Record<Exclude<Product, "today">, string> = { train: trainIcon, squad: squadIcon, board: boardIcon };

function useHash() {
  const [hash, setHash] = useState(location.hash);
  useEffect(() => {
    const on = () => setHash(location.hash);
    addEventListener("hashchange", on);
    return () => removeEventListener("hashchange", on);
  }, []);
  return hash || "#/";
}

function ProductIcon({ id }: { id: Product | "team" }) {
  if (id === "today") return <LayoutDashboard className="rail-lucide" aria-hidden="true" />;
  if (id === "team") return <Users className="rail-lucide" aria-hidden="true" />;
  return <span className="rail-svg" aria-hidden="true" dangerouslySetInnerHTML={{ __html: SVG[id] }} />;
}

function Tabs({ pages, active, label }: { pages: readonly PageLink[]; active: PageLink | undefined; label: string }) {
  return (
    <div className="rail-sub" role="tablist" aria-label={label}>
      {pages.map((p) => (
        <a key={p.id} role="tab" href={p.href} aria-selected={active === p} className={active === p ? "on" : ""}>
          {p.label}
        </a>
      ))}
    </div>
  );
}

export function SuiteNav({ current }: { current: Section }) {
  const session = useSession();
  const [theme, setTheme] = useTheme();
  // The AI's week proposal keeps going in any section: the rail says when it is ready.
  const aiWeek = useWeekJob();
  const { entitlements } = useRights();
  const coreActive = useCoreActive();
  const { team, teams, choose } = useTeam();
  const trainRight = useEntitlement("train");
  const chat = useChat();
  const hash = useHash();
  const product: Product | "team" = current === "match" ? "squad" : current;
  const right = (m: Module) => entitlements.find((x) => x.module === m);

  const products: { id: Product; label: string; hint: string; href: string; readOnly: boolean }[] = [];
  if (coreActive) products.push({ id: "today", label: n.today, hint: n.hints.today, href: "#/oggi", readOnly: false });
  for (const id of ["train", "squad", "board"] as const) {
    const r = right(id);
    if (r)
      products.push({
        id,
        label: n.products[id],
        hint: n.hints[id],
        href: id === "train" ? "#/settimana" : id === "squad" ? "#/partite" : "#/",
        readOnly: !r.active,
      });
  }
  const sections = PRODUCT_PAGES.filter((p) => p.owner === product && p.owner !== "today");
  const activeSection = pageOf(hash, sections);
  const activeTeamTab = product === "team" ? pageOf(hash, TEAM_PAGES) : undefined;
  const assistant = !!team && trainRight.active;
  const hint = (id: Product, fallback: string): ReactNode =>
    id === "train" && aiWeek.status === "running"
      ? it.modules.train.ai.weekWorking
      : id === "train" && aiWeek.status === "done"
        ? it.modules.train.ai.weekReady
        : fallback;

  const strip = product === "team" ? TEAM_PAGES : sections;
  const stripActive = product === "team" ? activeTeamTab : activeSection;

  return (
    <>
      <nav className="rail" data-product={product} aria-label={n.label}>
        <a className="rail-mark" href={coreActive ? "#/oggi" : "#/"} aria-label={it.suite}>
          <span className="rail-mark-icon" dangerouslySetInnerHTML={{ __html: markIcon }} />
          <span>{it.suite}</span>
        </a>

        {/* The active team and its pages: always there, whatever product is open. */}
        <div className="rail-group rail-team" aria-label={n.activeTeam} role="group">
          <a
            href="#/squadra"
            className={`suite-product rail-team-link${product === "team" ? " on" : ""}`}
            data-product="team"
            aria-current={product === "team" ? "page" : undefined}
          >
            <span className="rail-icon">
              <ProductIcon id="team" />
            </span>
            <span className="rail-text">
              <b>{team ? team.name : n.createTeam}</b>
              <small>{team ? [team.season, team.category].filter(Boolean).join(" · ") : n.teamShort}</small>
            </span>
          </a>
          {teams.length > 1 && team && (
            <select
              className="rail-team-switch"
              aria-label={n.activeTeam}
              value={team.id}
              onChange={(e) => choose(e.target.value)}
            >
              {teams.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name}
                </option>
              ))}
            </select>
          )}
          {team && <Tabs pages={TEAM_PAGES} active={activeTeamTab} label={n.teamSections} />}
        </div>

        <button type="button" className="rail-out" onClick={openCommands}>
          <Search className="rail-lucide" aria-hidden="true" />
          <span>{n.search}</span>
          <kbd>{n.searchKey}</kbd>
        </button>

        {products.map((p) => (
          <div key={p.id} className="rail-group">
            <a
              href={p.href}
              className={`suite-product${product === p.id ? " on" : ""}`}
              data-product={p.id}
              aria-current={product === p.id ? "page" : undefined}
            >
              <span className="rail-icon">
                <ProductIcon id={p.id} />
              </span>
              <span className="rail-text">
                <b>{p.label}</b>
                <small className={p.id === "train" && aiWeek.status === "running" ? "rail-ai" : ""}>
                  {p.readOnly ? n.readOnly : hint(p.id, p.hint)}
                </small>
              </span>
            </a>
            {product === p.id && sections.length > 1 && (
              <Tabs pages={sections} active={activeSection} label={n.tabsOf(p.label)} />
            )}
          </div>
        ))}

        <span className="grow" />
        {assistant && (
          <button
            type="button"
            className={`suite-product rail-assistant${chat.open ? " on" : ""}`}
            aria-expanded={chat.open}
            onClick={() => openChat(!chat.open)}
          >
            <span className="rail-icon">
              <MessagesSquare className="rail-lucide" aria-hidden="true" />
            </span>
            <span className="rail-text">
              <b>{n.assistant}</b>
              <small>{chat.busy ? n.assistantBusy : n.assistantHint}</small>
            </span>
          </button>
        )}
        <button
          type="button"
          className="rail-out"
          aria-pressed={theme === "light"}
          onClick={() => setTheme(theme === "light" ? "dark" : "light")}
        >
          {theme === "light" ? (
            <Moon className="rail-lucide" aria-hidden="true" />
          ) : (
            <Sun className="rail-lucide" aria-hidden="true" />
          )}
          {theme === "light" ? n.themeDark : n.themeLight}
        </button>
        {session.user && (
          <button type="button" className="rail-out" onClick={() => void session.signOut()}>
            <LogOut className="rail-lucide" aria-hidden="true" />
            {it.signOut}
          </button>
        )}
      </nav>

      {/* Phone: the sections of what is open, «Cerca» and the assistant, at the top of the page. */}
      <div className="suite-strip">
        {strip.length > 1 && (
          <div className="suite-strip-tabs modes" aria-hidden="true">
            {strip.map((p) => (
              <a key={p.id} href={p.href} tabIndex={-1} className={stripActive === p ? "on" : ""}>
                {p.label}
              </a>
            ))}
          </div>
        )}
        <span className="suite-strip-tools">
          <button type="button" className="ghost suite-strip-btn" aria-label={n.searchOpen} onClick={openCommands}>
            <Search className="rail-lucide" aria-hidden="true" />
          </button>
          {assistant && (
            <button
              type="button"
              className="ghost suite-strip-btn"
              aria-label={n.assistant}
              aria-expanded={chat.open}
              onClick={() => openChat(!chat.open)}
            >
              <MessagesSquare className="rail-lucide" aria-hidden="true" />
            </button>
          )}
        </span>
      </div>
    </>
  );
}
