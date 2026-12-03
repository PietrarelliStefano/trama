/**
 * The suite's rail (plan 2.0, T4; first redesign approved by Stefano on 21/11). At the top the active team,
 * with Rosa, Calendario and Staff under it (decision of 23/11: the team's core belongs to the team, not to
 * Squad); then «Cerca» (⌘K); then «Oggi» and the products the organisation has, each with its logo and
 * colour (docs/BRAND.md §1) and, when open, its sections; at the bottom the assistant, theme and sign-out.
 * On a phone the rail is a bar at the bottom with five items (Oggi, the products, the team) and the
 * sections, «Cerca» and the assistant sit in a strip at the top. Routes never change.
 */
import type { Module } from "@trama/plans";
import boardIcon from "@trama/tokens/icons/line/product-board.svg?raw";
import squadIcon from "@trama/tokens/icons/line/product-squad.svg?raw";
import trainIcon from "@trama/tokens/icons/line/product-train.svg?raw";
import rosterIcon from "@trama/tokens/icons/line/roster.svg?raw";
import todayIcon from "@trama/tokens/icons/line/today.svg?raw";
import markIcon from "@trama/tokens/icons/trama-mark.svg?raw";
import { LogOut, MessageSquareWarning, MessagesSquare, Moon, Search, ShieldCheck, Sun } from "lucide-react";
import {
  PhoneStrip,
  Rail,
  RailGroup,
  RailItem,
  RailMark,
  RailSpacer,
  RailSwitch,
  RailTabs,
  RailTool,
  SaveIndicator,
} from "@trama/ui";
import { useSaveStatus } from "./saves";
import { useEffect, useState, type ReactNode } from "react";
import { useBeta } from "./beta/beta";
import { it } from "./it";
import { openChat, useChat } from "./modules/train/ai/chatStore";
import { useWeekJob } from "./modules/train/ai/weekJob";
import { useAi, useCoreActive, useEntitlement, useRights } from "./rights";
import { useSession } from "./session";
import { openCommands } from "./shell/commands";
import { pageOf, PRODUCT_PAGES, TEAM_PAGES } from "./shell/pages";
import { useTeam } from "./team/team";
import { useTheme } from "./theme";

/** today, board, train, squad, match, or the team's own pages. */
export type Section = "today" | "board" | "train" | "squad" | "match" | "team" | "admin";

type Product = "today" | "board" | "train" | "squad";

const n = it.nav;
// The suite's drawn icons (packages/tokens/icons/line): shown only in the phone's bar, the column is text.
const SVG: Record<Product | "team", string> = {
  today: todayIcon,
  train: trainIcon,
  squad: squadIcon,
  board: boardIcon,
  team: rosterIcon,
};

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
  return <span className="rail-svg" aria-hidden="true" dangerouslySetInnerHTML={{ __html: SVG[id] }} />;
}

export function SuiteNav({ current }: { current: Section }) {
  const session = useSession();
  const [theme, setTheme] = useTheme();
  // The AI's week proposal keeps going in any section: the rail says when it is ready.
  // F5: one indicator for every save (session, match plan, week, field queue).
  const saveStatus = useSaveStatus();
  const aiWeek = useWeekJob();
  const { entitlements } = useRights();
  const coreActive = useCoreActive();
  const { team, teams, choose } = useTeam();
  const trainRight = useEntitlement("train");
  const chat = useChat();
  const hash = useHash();
  const product: Product | "team" | "admin" = current === "match" ? "squad" : current;
  const beta = useBeta();
  const right = (m: Module) => entitlements.find((x) => x.module === m);

  const products: { id: Product; label: string; href: string; readOnly: boolean }[] = [];
  if (coreActive) products.push({ id: "today", label: n.today, href: "#/oggi", readOnly: false });
  for (const id of ["train", "squad", "board"] as const) {
    const r = right(id);
    if (r)
      products.push({
        id,
        label: n.products[id],
        href: id === "train" ? "#/settimana" : id === "squad" ? "#/partite" : "#/",
        readOnly: !r.active,
      });
  }
  const sections = PRODUCT_PAGES.filter((p) => p.owner === product && p.owner !== "today");
  const activeSection = pageOf(hash, sections);
  const activeTeamTab = product === "team" ? pageOf(hash, TEAM_PAGES) : undefined;
  const ai = useAi();
  const assistant = !!team && trainRight.active && ai.train;
  // d1: a name only, with a line under it when there is something to say (read only, the AI's week).
  const hint = (id: Product): ReactNode =>
    id === "train" && aiWeek.status === "running"
      ? it.modules.train.ai.weekWorking
      : id === "train" && aiWeek.status === "done"
        ? it.modules.train.ai.weekReady
        : null;

  const strip = product === "team" ? TEAM_PAGES : sections;
  const stripActive = product === "team" ? activeTeamTab : activeSection;

  return (
    <>
      <Rail label={n.label} product={product}>
        <RailMark href={coreActive ? "#/oggi" : "#/"} label={it.suite} svg={markIcon} />

        {/* The active team and its pages: always there, whatever product is open. */}
        <RailGroup label={n.activeTeam} team>
          <RailItem
            href="#/squadra"
            color="team"
            team
            active={product === "team"}
            icon={<ProductIcon id="team" />}
            title={team ? team.name : n.createTeam}
            hint={team ? [team.season, team.category].filter(Boolean).join(" · ") : n.teamShort}
          />
          {teams.length > 1 && team && (
            <RailSwitch
              label={n.activeTeam}
              value={team.id}
              options={teams.map((t) => ({ value: t.id, label: t.name }))}
              onChange={choose}
            />
          )}
          {team && <RailTabs pages={TEAM_PAGES} activeId={activeTeamTab?.id} label={n.teamSections} />}
        </RailGroup>

        <RailTool
          icon={<Search className="rail-lucide" aria-hidden="true" />}
          shortcut={n.searchKey}
          onClick={openCommands}
        >
          {n.search}
        </RailTool>

        {products.map((p) => (
          <RailGroup key={p.id}>
            <RailItem
              href={p.href}
              color={p.id}
              active={product === p.id}
              icon={<ProductIcon id={p.id} />}
              title={p.label}
              hint={p.readOnly ? n.readOnly : hint(p.id)}
              busy={p.id === "train" && aiWeek.status === "running"}
            />
            {product === p.id && sections.length > 1 && (
              <RailTabs pages={sections} activeId={activeSection?.id} label={n.tabsOf(p.label)} />
            )}
          </RailGroup>
        ))}

        <RailSpacer />
        <SaveIndicator state={saveStatus} />
        {beta.admin && (
          <RailItem
            href="#/admin"
            color="today"
            active={product === "admin"}
            icon={<ShieldCheck className="rail-lucide" aria-hidden="true" />}
            title={it.admin.nav}
          />
        )}
        {session.user && !beta.admin && (
          <RailTool
            icon={<MessageSquareWarning className="rail-lucide" aria-hidden="true" />}
            onClick={beta.openReport}
          >
            {it.beta.report}
          </RailTool>
        )}
        {assistant && (
          <RailItem
            color="assistant"
            active={chat.open}
            expanded={chat.open}
            onClick={() => openChat(!chat.open)}
            icon={<MessagesSquare className="rail-lucide" aria-hidden="true" />}
            title={n.assistant}
            hint={chat.busy ? n.assistantBusy : null}
          />
        )}
        <RailTool
          icon={
            theme === "light" ? (
              <Moon className="rail-lucide" aria-hidden="true" />
            ) : (
              <Sun className="rail-lucide" aria-hidden="true" />
            )
          }
          pressed={theme === "light"}
          onClick={() => setTheme(theme === "light" ? "dark" : "light")}
        >
          {theme === "light" ? n.themeDark : n.themeLight}
        </RailTool>
        {session.user && (
          <RailTool icon={<LogOut className="rail-lucide" aria-hidden="true" />} onClick={() => void session.signOut()}>
            {it.signOut}
          </RailTool>
        )}
      </Rail>

      {/* Phone: the sections of what is open, «Cerca» and the assistant, at the top of the page. */}
      <PhoneStrip pages={strip} activeId={stripActive?.id}>
        {saveStatus.kind !== "saved" && saveStatus.kind !== "idle" && <SaveIndicator state={saveStatus} />}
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
      </PhoneStrip>
    </>
  );
}
