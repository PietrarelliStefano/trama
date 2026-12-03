/**
 * Rights of the active organisation (my_entitlements, docs/TRAINMIND_SCORPORO.md §12.6): which modules
 * the app shows and with which limits. The database decides; this only reads.
 */
import type { Entitlement } from "@trama/core-data";
import type { LimitValue, Module } from "@trama/plans";
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { core } from "./store";
import { useTeam } from "./team/team";

export interface RightsState {
  loading: boolean;
  error: string;
  entitlements: Entitlement[];
  /** Reads the rights again (after a checkout, §12.6) and returns them. */
  refresh(): Promise<Entitlement[]>;
}

const RightsContext = createContext<RightsState | null>(null);

export function RightsProvider({ children }: { children: ReactNode }) {
  const { orgId, loading: teamLoading, error: teamError } = useTeam();
  const [state, setState] = useState<Omit<RightsState, "refresh">>({ loading: true, error: "", entitlements: [] });

  useEffect(() => {
    if (!orgId) {
      // No organisation (it could not be loaded): no rights, and say why.
      if (!teamLoading) setState({ loading: false, error: teamError, entitlements: [] });
      return;
    }
    let alive = true;
    core
      .myEntitlements(orgId)
      .then((entitlements) => alive && setState({ loading: false, error: "", entitlements }))
      .catch((e: Error) => alive && setState({ loading: false, error: e.message, entitlements: [] }));
    return () => {
      alive = false;
    };
  }, [orgId, teamLoading, teamError]);

  const refresh = useCallback(async () => {
    if (!orgId) return [];
    const entitlements = await core.myEntitlements(orgId);
    setState({ loading: false, error: "", entitlements });
    return entitlements;
  }, [orgId]);
  const value = useMemo(() => ({ ...state, refresh }), [state, refresh]);

  return <RightsContext.Provider value={value}>{children}</RightsContext.Provider>;
}

export function useRights(): RightsState {
  const r = useContext(RightsContext);
  if (!r) throw new Error("useRights fuori da RightsProvider");
  return r;
}

export interface ModuleRight {
  /** The organisation has (or had) the module: it appears in the navigation. */
  known: boolean;
  /** Usable now; known but not active = expired, read only. */
  active: boolean;
  tier: Entitlement["tier"] | null;
  status: Entitlement["status"] | null;
  validUntil: string | null;
}

/** The right of the active organisation on a module (§12.6 useEntitlement). */
export function useEntitlement(module: Module): ModuleRight {
  const { entitlements } = useRights();
  return useMemo(() => {
    const e = entitlements.find((x) => x.module === module);
    return {
      known: !!e,
      active: !!e?.active,
      tier: e?.tier ?? null,
      status: e?.status ?? null,
      validUntil: e?.validUntil ?? null,
    };
  }, [entitlements, module]);
}

/** A limit of the module's tier (null when the module is not usable). -1 = unlimited. */
export function useLimit(module: Module, key: string): LimitValue | null {
  const { entitlements } = useRights();
  const e = entitlements.find((x) => x.module === module && x.active);
  return e?.limits[key] ?? null;
}

/** The core (squad, calendar, attendance) is visible with any active module (§12.4). */
export function useCoreActive(): boolean {
  const { entitlements } = useRights();
  return entitlements.some((e) => e.active);
}

/**
 * The AI of Train (and the board from text) for this organisation, the same rule as `/api/ai`: any active Train,
 * free included (decision of Stefano, 25/11/2026), or Trama Board Pro for the board from text. The free plan is held
 * by the database, not by hiding buttons: few monthly credits per person and a cap in euro on what the whole free plan
 * spends in a month (ai_begin, migration 20261125150000_ai_credits); a refusal comes back as an Italian message.
 */
export function useAi(): { train: boolean; board: boolean } {
  const train = useEntitlement("train");
  const board = useEntitlement("board");
  const trainAi = train.active;
  return { train: trainAi, board: trainAi || (board.active && board.tier !== null && board.tier !== "free") };
}
