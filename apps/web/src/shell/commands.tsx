/**
 * ⌘K for the whole suite (plan 2.0, T4): every page the organisation has, the team's players, the other
 * teams and a few actions. Opened with ⌘K / Ctrl+K anywhere, or from «Cerca» in the rail.
 */
import type { Player } from "@trama/core-data";
import { playerName } from "@trama/core-data";
import { CommandPalette, type Command } from "@trama/ui";
import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { it } from "../it";
import { openChat, useChat } from "../modules/train/ai/chatStore";
import { useAi, useCoreActive, useEntitlement } from "../rights";
import { core } from "../store";
import { track } from "../telemetry/telemetry";
import { useTeam } from "../team/team";
import { useTheme } from "../theme";
import { PRODUCT_PAGES, TEAM_PAGES } from "./pages";

let open = false;
const listeners = new Set<() => void>();
const set = (v: boolean) => {
  open = v;
  listeners.forEach((l) => l());
};
/** Opens ⌘K (the rail's «Cerca»). */
export const openCommands = () => set(true);
const useOpen = () =>
  useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => open,
  );

const n = it.nav;
const go = (href: string) => () => (location.hash = href);

export function CommandHost() {
  const isOpen = useOpen();
  const { team, teams, choose } = useTeam();
  const coreActive = useCoreActive();
  const train = useEntitlement("train");
  const ai = useAi();
  const squad = useEntitlement("squad");
  const board = useEntitlement("board");
  const chat = useChat();
  const [theme, setTheme] = useTheme();
  const [players, setPlayers] = useState<Player[]>([]);

  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        set(!open);
      }
    };
    addEventListener("keydown", key);
    return () => removeEventListener("keydown", key);
  }, []);
  // The players are read when ⌘K opens: names stay on the device, nothing goes to a server.
  useEffect(() => {
    if (!isOpen || !team) return;
    void core.listPlayers(team.id).then(setPlayers, () => setPlayers([]));
  }, [isOpen, team]);

  const commands = useMemo<Command[]>(() => {
    const known = { today: coreActive, train: train.known, squad: squad.known, board: board.known, team: true };
    const product = { today: n.today, train: n.products.train, squad: n.products.squad, board: n.products.board };
    const list: Command[] = [];
    for (const p of PRODUCT_PAGES.filter((p) => known[p.owner]))
      list.push({
        id: `page-${p.id}`,
        label: p.label,
        group: p.owner === "today" ? n.commands.today : product[p.owner as keyof typeof product],
        keywords: p.keywords,
        onSelect: go(p.href),
      });
    if (team)
      for (const p of TEAM_PAGES)
        list.push({
          id: `page-${p.id}`,
          label: p.label,
          group: `${n.commands.team} · ${team.name}`,
          keywords: p.keywords,
          onSelect: go(p.href),
        });
    else list.push({ id: "team-create", label: n.createTeam, group: n.commands.team, onSelect: go("#/squadra") });
    for (const p of players)
      list.push({
        id: `player-${p.id}`,
        label: playerName(p),
        group: n.commands.players,
        hint: p.number !== null ? String(p.number) : undefined,
        keywords: p.positions.join(" "),
        onSelect: go(`#/squadra/giocatore/${p.id}`),
      } as Command);
    for (const t of teams.filter((t) => t.id !== team?.id))
      list.push({
        id: `team-${t.id}`,
        label: n.commands.switchTeam(t.name),
        group: n.commands.actions,
        onSelect: () => choose(t.id),
      });
    if (team && train.active && ai.train)
      list.push({
        id: "assistant",
        label: chat.open ? n.commands.closeAssistant : n.commands.openAssistant,
        group: n.commands.actions,
        onSelect: () => openChat(!chat.open),
      });
    list.push({
      id: "theme",
      label: theme === "light" ? n.commands.themeDark : n.commands.themeLight,
      group: n.commands.actions,
      onSelect: () => setTheme(theme === "light" ? "dark" : "light"),
    });
    return list;
  }, [coreActive, train, ai.train, squad, board, team, teams, players, chat.open, theme, choose, setTheme]);

  // ⌘K used = something chosen from it (docs/BETA_ADMIN.md §5).
  const counted = useMemo(
    () =>
      commands.map((c) => ({
        ...c,
        onSelect: () => {
          track("search.used");
          c.onSelect();
        },
      })),
    [commands],
  );
  return <CommandPalette open={isOpen} onClose={() => set(false)} commands={counted} />;
}
