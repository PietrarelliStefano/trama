/**
 * The active team of the suite: the user's organisation (personal space for now) and its teams,
 * from the core. The chosen team is remembered on this device.
 */
import type { Team, TeamInput } from "@trama/core-data";
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { it } from "../it";
import { useSession } from "../session";
import { core } from "../store";

const TEAM_KEY = "trama.team";

export interface TeamState {
  loading: boolean;
  error: string;
  orgId: string | null;
  teams: Team[];
  team: Team | null;
  choose(id: string): void;
  /** Reads the teams again (after an import). */
  reload(): Promise<void>;
  createTeam(input: TeamInput): Promise<Team>;
  updateTeam(input: TeamInput): Promise<void>;
}

const TeamContext = createContext<TeamState | null>(null);

const remembered = () => {
  try {
    return localStorage.getItem(TEAM_KEY);
  } catch {
    return null;
  }
};

export function TeamProvider({ children }: { children: ReactNode }) {
  const { user, accounts } = useSession();
  const [orgId, setOrgId] = useState<string | null>(null);
  const [teams, setTeams] = useState<Team[]>([]);
  const [chosen, setChosen] = useState<string | null>(remembered);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    if (accounts && !user) return;
    let alive = true;
    setLoading(true);
    (async () => {
      const org = await core.ensurePersonalOrg();
      const list = await core.listTeams(org);
      if (!alive) return;
      setOrgId(org);
      setTeams(list);
    })()
      .catch((e: Error) => alive && setError(e.message))
      .finally(() => alive && setLoading(false));
    return () => {
      alive = false;
    };
  }, [user, accounts]);

  const choose = useCallback((id: string) => {
    setChosen(id);
    try {
      localStorage.setItem(TEAM_KEY, id);
    } catch {
      // Storage blocked: the choice lasts until the page closes.
    }
  }, []);

  const value = useMemo<TeamState>(() => {
    const team = teams.find((t) => t.id === chosen) ?? teams[0] ?? null;
    return {
      loading,
      error,
      orgId,
      teams,
      team,
      choose,
      async reload() {
        if (orgId) setTeams(await core.listTeams(orgId));
      },
      async createTeam(input) {
        if (!orgId) throw new Error(error || it.team.loading);
        const t = await core.createTeam(orgId, input);
        setTeams((list) => [...list, t].sort((a, b) => a.name.localeCompare(b.name, "it")));
        choose(t.id);
        return t;
      },
      async updateTeam(input) {
        if (!team) return;
        const t = await core.updateTeam(team.id, input);
        setTeams((list) => list.map((x) => (x.id === t.id ? t : x)));
      },
    };
  }, [teams, chosen, loading, error, orgId, choose]);

  return <TeamContext.Provider value={value}>{children}</TeamContext.Provider>;
}

export function useTeam(): TeamState {
  const t = useContext(TeamContext);
  if (!t) throw new Error("useTeam fuori da TeamProvider");
  return t;
}
