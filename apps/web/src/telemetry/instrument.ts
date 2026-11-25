/**
 * Where the actions of the beta are counted (docs/BETA_ADMIN.md §5): after a save of the core or of a board
 * succeeds, one event. Measuring at the data layer keeps the pages untouched and catches every way to the same
 * save (page, ⌘K, import). Autosaves count once per object every quarter of an hour.
 */
import type { BoardStore } from "@trama/board-store";
import type { AttendanceInput, CoreApi, EventInput } from "@trama/core-data";
import { track, trackOnce } from "./telemetry";

type Rule = (args: readonly unknown[]) => void;

const key = (args: readonly unknown[]) => String(args[0] ?? "");

const CORE_RULES: { [K in keyof CoreApi]?: Rule } = {
  createPlayer: () => track("player.created"),
  createEvent: (a) => {
    const kind = (a[1] as EventInput | undefined)?.kind;
    track("event.created", kind ? { kind } : {});
  },
  setAttendance: (a) =>
    trackOnce("attendance.saved", key(a), {
      with_rpe: ((a[1] as AttendanceInput[] | undefined) ?? []).some((e) => e.rpe !== null && e.rpe !== undefined),
    }),
  addAvailability: () => track("availability.saved"),
  saveSession: (a) => trackOnce("session.saved", key(a)),
  saveTrainWeek: (a) => trackOnce("week.saved", `${key(a)}|${String(a[1] ?? "")}`),
  saveWeekModel: (a) => trackOnce("weekmodel.saved", String(a[3] ?? a[1] ?? "")),
  saveDrill: (a) => trackOnce("drill.saved", String(a[2] ?? "new")),
  saveSeason: (a) => trackOnce("season.saved", String(a[2] ?? "new")),
  savePrinciple: (a) => trackOnce("principle.saved", String(a[2] ?? "new")),
  rate: (a) => trackOnce("rating.saved", key(a)),
  saveEvaluation: (a) => trackOnce("evaluation.saved", String(a[1] ?? "new")),
  applyFieldOps: (a) =>
    track("fieldmode.synced", { ops: Math.min(100000, (a[0] as unknown[] | undefined)?.length ?? 0) }),
  createShare: (a) => track("share.created", { kind: a[0] === "week" ? "week" : "session" }),
  setCallups: (a) => trackOnce("callup.saved", key(a)),
  saveLineup: (a) => trackOnce("lineup.saved", key(a)),
  setMatchPlayers: (a) => trackOnce("result.saved", key(a)),
  saveMatchPlan: (a) => trackOnce("matchplan.saved", key(a)),
  createInvite: () => track("staff.invited"),
};

const BOARD_RULES: { [K in keyof BoardStore]?: Rule } = {
  createBoard: () => track("board.saved"),
  saveBoard: (a) => trackOnce("board.saved", String((a[0] as { id?: string } | undefined)?.id ?? "")),
};

/** The same object, with an event after each successful call that has a rule. */
function instrument<T extends object>(target: T, rules: { [K in keyof T]?: Rule }): T {
  return new Proxy(target, {
    get(t, prop, receiver) {
      const value = Reflect.get(t, prop, receiver) as unknown;
      const rule = rules[prop as keyof T];
      if (typeof value !== "function" || !rule) return value;
      return (...args: unknown[]) => {
        const out = (value as (...a: unknown[]) => unknown).apply(t, args);
        Promise.resolve(out).then(
          () => rule(args),
          () => undefined,
        );
        return out;
      };
    },
  });
}

export const instrumentCore = (core: CoreApi): CoreApi => instrument(core, CORE_RULES);
export const instrumentBoards = (store: BoardStore): BoardStore => instrument(store, BOARD_RULES);
