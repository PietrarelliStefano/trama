/**
 * Proposal of the groups of a session (docs/TRAIN_STAGIONE_E_GIOCATORI.md §2 F7, §5.5). In order, each
 * player present goes into the first group that takes them:
 * 1. goalkeepers → goalkeepers group, if a goalkeeping coach is assigned to the team;
 * 2. recovery if they played ≥ 60 minutes in a match ended less than 48 hours before the session, or have
 *    a red light, or an injury/illness still running with «rientro graduale» in the note;
 * 3. main for everyone else.
 * A group that would hold one player and has no one responsible gives the player back to the main group,
 * with a warning. The coach confirms or changes the proposal.
 */
import type { SessionGroup } from "./week";

export interface GroupPlayer {
  id: string;
  goalkeeper: boolean;
  /** Minutes played in a match ended less than 48 hours before the session. */
  recentMatchMinutes: number;
  red: boolean;
  gradualReturn: boolean;
}

export type GroupWarning = { kind: "alone"; group: "recovery" | "goalkeepers"; playerId: string };

export interface GroupProposal {
  groups: SessionGroup[];
  warnings: GroupWarning[];
}

/** Why a player goes into recovery (for the coach). */
export type RecoveryReason = "match" | "red" | "gradual";

export const recoveryReason = (p: GroupPlayer): RecoveryReason | null =>
  p.recentMatchMinutes >= 60 ? "match" : p.red ? "red" : p.gradualReturn ? "gradual" : null;

export function proposeGroups(
  present: readonly GroupPlayer[],
  staff: { goalkeepingCoach?: string | null; fitnessCoach?: string | null },
  names: { recovery: string; goalkeepers: string },
): GroupProposal {
  const warnings: GroupWarning[] = [];
  const keepers = staff.goalkeepingCoach ? present.filter((p) => p.goalkeeper).map((p) => p.id) : [];
  const recovery = present.filter((p) => !keepers.includes(p.id) && recoveryReason(p)).map((p) => p.id);
  const groups: SessionGroup[] = [];
  const add = (
    id: string,
    kind: "recovery" | "goalkeepers",
    name: string,
    ids: string[],
    owner: string | null | undefined,
  ) => {
    if (!ids.length) return;
    if (ids.length === 1 && !owner) {
      warnings.push({ kind: "alone", group: kind, playerId: ids[0]! });
      return;
    }
    groups.push({ id, name, kind, playerIds: ids, items: [], ...(owner ? { ownerUserId: owner } : {}) });
  };
  add("goalkeepers", "goalkeepers", names.goalkeepers, keepers, staff.goalkeepingCoach);
  add("recovery", "recovery", names.recovery, recovery, staff.fitnessCoach);
  return { groups, warnings };
}
