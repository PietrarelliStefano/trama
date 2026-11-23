/**
 * One session of the week (block 6): focus, planned RPE, notes, the exercises with their drawing (Trama
 * Board editor), the library (the organisation's and TrainMind's base drills), the teams of the day and
 * the print page. Everything is saved in the session document (`session/1`).
 */
import { useConfirm } from "@trama/ui";
import { AttendancePanel } from "../../team/Calendar";
import type { BoardDoc } from "@trama/board-core";
import type { BoardEditorElement } from "@trama/board-editor";
import {
  outOn,
  recentlyBack,
  type SessionGuest,
  type Drill,
  type ExerciseOutcome,
  type LineupDoc,
  type Player,
  type SessionOutcome,
  type SessionInput,
  type SessionRating,
  type Team,
} from "@trama/core-data";
import { playerName } from "@trama/core-data";
import {
  addDays,
  MD_INFO,
  mdOffset,
  mondayOf,
  readSessionDoc,
  sessionDoc,
  suggestDrills,
  type Exercise,
  type SessionDocV2,
  type SessionGroup,
  type GroupKind,
  groupMembers,
  mainOf,
  MAX_EXTRA_GROUPS,
  proposeGroups,
  sessionDocOf,
  type SessionTeam,
  type SuggestContext,
  type SuggestReason,
  type Weekday,
  matchProblems,
} from "@trama/method";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { it } from "../../it";
import { core } from "../../store";
import { localIso, localParts, today } from "../../team/dates";
import { EditorHost } from "../board/hosts";
import {
  blankBoard,
  boardSvg,
  exerciseBoard,
  exerciseText,
  fromDrill,
  libraryEntries,
  newerInLibrary,
  searchLibrary,
  moveInTeams,
  sessionTeams,
  sideStats,
  startersTeams,
  stepsOf,
  toDrillInput,
  type ExerciseStep,
  type TeamSlot,
} from "./exercises";
import { useSession } from "../../session";
import { groupInputs, sessionScope } from "./groups";
import { ShareButton } from "./ShareButton";
import { adaptSession, drawExercise, proposeExercise, proposeSession } from "./ai/aiClient";
import { aiContext, scrubNames } from "./ai/context";
import { describeExercise, draftExercise, withDrawing } from "./ai/drafts";
import { ALL_POSITIONS, isMatchEve, roleOf } from "@trama/lineup";
import { exercisesBetween, loadSeasonData, seasonAt } from "./season";
import { timersOf, type WeekData, type WeekItem } from "./week";
import { duplicateSession, moveSession } from "./weekTools";

const t = it.modules.train;
const s = it.modules.train.sessionEdit;

/** A guest as a player of the session (for counts, teams and groups); never in the squad. */
const guestPlayer = (g: SessionGuest, teamId: string): Player => ({
  id: g.id,
  teamId,
  firstName: null,
  lastName: g.name,
  number: null,
  positions: g.positions,
  foot: null,
  birthYear: null,
  userId: null,
});
const shortDay = (d: string) => `${d.slice(8, 10)}/${d.slice(5, 7)}`;
const ai = it.modules.train.ai;
const PHASES = ["attivazione", "iniziale", "centrale", "finale", "condizionale"] as const;
const mean = (xs: number[]) => (xs.length ? Math.round((xs.reduce((a, b) => a + b, 0) / xs.length) * 10) / 10 : null);
const phaseName = (p: string) => t.phases[p as keyof typeof t.phases] ?? p;

function Preview({ exercise, className = "thumb" }: { exercise: Exercise; className?: string }) {
  const svg = useMemo(() => {
    const b = exerciseBoard(exercise);
    return b ? boardSvg(b, exercise.name) : null;
  }, [exercise]);
  if (!svg) return <div className={`${className} empty`}>{s.noDrawing}</div>;
  return <div className={className} dangerouslySetInnerHTML={{ __html: svg }} />;
}

/** Everything written on an exercise, read only (TrainMind's exercise card inside the session). */
function ExerciseDetails({ exercise: e }: { exercise: Exercise }) {
  const rows: [string, string][] = (
    [
      [s.space, e.space],
      [s.players, e.players],
      [s.principle, e.principle],
      [s.description, e.description],
      [s.coaching, e.coaching],
      [s.system, e.system ?? ""],
      [s.constraints, exerciseText(e.constraints)],
      [s.setup, exerciseText(e.setup)],
      [s.conditional, exerciseText(e.conditional)],
    ] as [string, string][]
  ).filter(([, v]) => v.trim());
  const steps = stepsOf(e).filter((st) => st.title || st.players || st.description);
  return (
    <div className="tu-detail-band exercise-details">
      {exerciseBoard(e) ? (
        <Preview exercise={e} className="drawing" />
      ) : (
        <span className="muted small">{s.noDrawing}</span>
      )}
      <div className="stack tight">
        <dl className="tu-details">
          {rows.map(([label, value]) => (
            <div key={label}>
              <dt className="muted small">{label}</dt>
              <dd>{value}</dd>
            </div>
          ))}
        </dl>
        {steps.length > 0 && (
          <div>
            <span className="muted small">{s.steps}</span>
            <ol>
              {steps.map((st, i) => (
                <li key={i}>
                  {st.title && <b>{st.title}</b>} {st.players && <span className="muted">{st.players}</span>}
                  {st.description && <div className="tu-pre-line">{st.description}</div>}
                </li>
              ))}
            </ol>
          </div>
        )}
      </div>
    </div>
  );
}

/** Days a session can go to: not the match day; for a move not its own day nor a day that has a training. */
function freeDays(week: WeekData, own: number, duplicate: boolean): Weekday[] {
  return ([0, 1, 2, 3, 4, 5, 6] as Weekday[]).filter(
    (d) =>
      !week.items.some((i) => i.day === d && i.event.kind === "match") &&
      (duplicate || (d !== own && !week.items.some((i) => i.day === d && i.event.kind === "training"))),
  );
}

function useDialog() {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    ref.current?.showModal();
  }, []);
  return ref;
}

function reasonText(r: SuggestReason, principle: (id: string) => string): string {
  switch (r.kind) {
    case "cycle":
      return s.reasons.cycle(principle(r.principleId));
    case "model":
      return s.reasons.model(principle(r.principleId));
    case "match":
      return s.reasons.match(principle(r.principleId));
    case "md":
      return r.fits ? s.reasons.mdFits : s.reasons.mdNot;
    case "players":
      return s.reasons.players(r.present);
    case "category":
      return s.reasons.category;
    case "usedRecently":
      return s.reasons.usedRecently;
    case "usedThisWeek":
      return s.reasons.usedThisWeek;
    case "untagged":
      return s.reasons.untagged;
  }
}

export interface SuggestInput {
  context: SuggestContext;
  principleName: (id: string) => string;
}

function LibraryDialog({
  drills,
  suggest,
  onPick,
  onClose,
}: {
  drills: readonly Drill[];
  suggest: SuggestInput | null;
  onPick: (e: Exercise) => void;
  onClose: () => void;
}) {
  const ref = useDialog();
  const [query, setQuery] = useState("");
  const [phase, setPhase] = useState("");
  const entries = useMemo(() => libraryEntries(drills), [drills]);
  const found = searchLibrary(entries, query, phase).slice(0, 60);
  const suggested = useMemo(
    () =>
      suggest && drills.some((d) => d.tags)
        ? suggestDrills(
            drills.map((d) => ({ id: d.id, name: d.name, tags: d.tags })),
            suggest.context,
          ).filter((x) => x.reasons[0]?.kind !== "untagged")
        : [],
    [drills, suggest],
  );
  return (
    <dialog ref={ref} onClose={onClose} className="wide" aria-labelledby="library-title">
      <div className="stack">
        <div className="row between">
          <h2 id="library-title">{s.libraryTitle}</h2>
          <button className="ghost" onClick={() => ref.current?.close()}>
            {t.close}
          </button>
        </div>
        <div className="row">
          <label className="field grow">
            <span>{s.search}</span>
            <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} autoFocus />
          </label>
          <label className="field small">
            <span>{s.phase}</span>
            <select value={phase} onChange={(e) => setPhase(e.target.value)}>
              <option value="">{s.allPhases}</option>
              {PHASES.map((p) => (
                <option key={p} value={p}>
                  {phaseName(p)}
                </option>
              ))}
            </select>
          </label>
        </div>
        <button
          className="ghost"
          onClick={() => {
            onPick({
              name: s.newExercise,
              phase: "centrale",
              minutes: 15,
              space: "",
              players: "",
              description: "",
              principle: "",
              coaching: "",
            });
            ref.current?.close();
          }}
        >
          + {s.blank}
        </button>
        {!query && !phase && suggested.length > 0 && (
          <div className="stack tight suggested">
            <h3>{s.suggested}</h3>
            <ul className="library">
              {suggested.map((x) => {
                const e = entries.find((en) => en.key === `org:${x.id}`)!;
                return (
                  <li key={x.id}>
                    <button
                      className="library-item"
                      onClick={() => {
                        onPick(structuredClone(e.exercise));
                        ref.current?.close();
                      }}
                    >
                      <Preview exercise={e.exercise} />
                      <span className="stack tight">
                        <b>{e.exercise.name}</b>
                        <span className="muted small">
                          {x.reasons.map((r) => reasonText(r, suggest!.principleName)).join(" · ") || s.reasons.none}
                        </span>
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
            <h3>{s.all}</h3>
          </div>
        )}
        {!found.length && <p className="muted">{s.noResults}</p>}
        <ul className="library">
          {found.map((e) => (
            <li key={e.key}>
              <button
                className="library-item"
                onClick={() => {
                  onPick(structuredClone(e.exercise));
                  ref.current?.close();
                }}
              >
                <Preview exercise={e.exercise} />
                <span className="stack tight">
                  <b>{e.exercise.name}</b>
                  <span className="muted">
                    {phaseName(String(e.exercise.phase))} · {t.minutes(e.exercise.minutes)} ·{" "}
                    {e.source === "org" ? s.fromOrg : s.fromBase}
                  </span>
                  {e.exercise.principle && <span className="muted small">{e.exercise.principle}</span>}
                </span>
              </button>
            </li>
          ))}
        </ul>
      </div>
    </dialog>
  );
}

export function DrawDialog({
  board,
  onSave,
  onClose,
}: {
  board: BoardDoc;
  onSave: (b: BoardDoc) => void;
  onClose: () => void;
}) {
  const ref = useDialog();
  const editor = useRef<BoardEditorElement | null>(null);
  const last = useRef<BoardDoc>(board);
  const onChange = useCallback((b: BoardDoc) => (last.current = b), []);
  return (
    <dialog ref={ref} onClose={onClose} className="full" aria-label={s.draw}>
      <div className="draw">
        <div className="row between">
          <h2>{s.draw}</h2>
          <div className="row">
            <button onClick={() => ref.current?.close()}>{it.cancel}</button>
            <button
              className="primary"
              onClick={() => {
                onSave(last.current);
                ref.current?.close();
              }}
            >
              {s.useDrawing}
            </button>
          </div>
        </div>
        <div className="draw-host">
          <EditorHost ref={editor} doc={board} onChange={onChange} />
        </div>
      </div>
    </dialog>
  );
}

function ExerciseDialog({
  exercise,
  drills,
  orgId,
  onSave,
  onLibrary,
  onClose,
  aiTools,
}: {
  exercise: Exercise;
  drills: readonly Drill[];
  orgId: string;
  onSave: (e: Exercise) => void;
  onLibrary: () => void;
  onClose: () => void;
  /** The AI on this exercise (TrainMind's «sostituisci» and drawing), when the user can plan. */
  aiTools?: { replace: (e: Exercise, change: string) => Promise<Exercise>; draw: (e: Exercise) => Promise<Exercise> };
}) {
  const ref = useDialog();
  const [e, setE] = useState<Exercise>(exercise);
  const [change, setChange] = useState("");
  const [aiBusy, setAiBusy] = useState(false);
  const runAi = async (fn: () => Promise<Exercise>) => {
    setAiBusy(true);
    setError("");
    try {
      setE(await fn());
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setAiBusy(false);
    }
  };
  const [drawing, setDrawing] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const newer = newerInLibrary(e, drills);
  const set = (patch: Partial<Exercise>) => setE({ ...e, ...patch });
  const text = (key: "space" | "players" | "principle", label: string) => (
    <label className="field grow">
      <span>{label}</span>
      <input value={(e[key] as string) ?? ""} onChange={(x) => set({ [key]: x.target.value })} />
    </label>
  );
  return (
    // The drawing dialog lives inside this one: its close event reaches here too (React bubbles it).
    <dialog
      ref={ref}
      onClose={(x) => x.target === x.currentTarget && onClose()}
      className="wide"
      aria-labelledby="exercise-title"
    >
      <form
        className="stack"
        onSubmit={(x) => {
          x.preventDefault();
          onSave(e);
          ref.current?.close();
        }}
      >
        <h2 id="exercise-title">{s.editTitle}</h2>
        {newer && (
          <p className="notice">
            {s.newer}{" "}
            <button type="button" className="link" onClick={() => setE({ ...fromDrill(newer), minutes: e.minutes })}>
              {s.takeNewer}
            </button>
          </p>
        )}
        <div className="exercise-edit">
          <div className="stack">
            <Preview exercise={e} className="drawing" />
            <div className="row">
              <button type="button" onClick={() => setDrawing(true)}>
                {exerciseBoard(e) ? s.editDrawing : s.newDrawing}
              </button>
              {(e.board !== undefined || e.schema !== undefined) && (
                <button
                  type="button"
                  className="ghost"
                  onClick={() => {
                    const { board: _b, schema: _s, ...rest } = e;
                    setE(rest);
                  }}
                >
                  {s.removeDrawing}
                </button>
              )}
            </div>
          </div>
          <div className="stack">
            <label className="field">
              <span>{s.name}</span>
              <input required maxLength={120} value={e.name} onChange={(x) => set({ name: x.target.value })} />
            </label>
            <div className="row">
              <label className="field small">
                <span>{s.phase}</span>
                <select value={String(e.phase)} onChange={(x) => set({ phase: x.target.value })}>
                  {PHASES.map((p) => (
                    <option key={p} value={p}>
                      {phaseName(p)}
                    </option>
                  ))}
                </select>
              </label>
              <label className="field small">
                <span>{s.minutes}</span>
                <input
                  inputMode="numeric"
                  value={e.minutes}
                  onChange={(x) => set({ minutes: Number(x.target.value.replace(/\D/g, "")) || 0 })}
                />
              </label>
            </div>
            <div className="row">
              {text("space", s.space)}
              {text("players", s.players)}
            </div>
            {text("principle", s.principle)}
            <label className="field">
              <span>{s.description}</span>
              <textarea rows={3} value={e.description} onChange={(x) => set({ description: x.target.value })} />
            </label>
            <label className="field">
              <span>{s.coaching}</span>
              <textarea rows={2} value={e.coaching} onChange={(x) => set({ coaching: x.target.value })} />
            </label>
            <label className="field">
              <span>{s.system}</span>
              <input value={e.system ?? ""} onChange={(x) => set({ system: x.target.value })} />
            </label>
            {(
              [
                ["constraints", s.constraints],
                ["setup", s.setup],
                ["conditional", s.conditional],
              ] as const
            ).map(([key, label]) => (
              <label key={key} className="field">
                <span>{label}</span>
                <textarea rows={2} value={exerciseText(e[key])} onChange={(x) => set({ [key]: x.target.value })} />
              </label>
            ))}
            <fieldset className="stack tight">
              <legend className="muted small">{s.steps}</legend>
              {stepsOf(e).map((st, i, all) => {
                const put = (patch: Partial<ExerciseStep>) =>
                  set({ steps: all.map((x, k) => (k === i ? { ...x, ...patch } : x)) });
                return (
                  <div key={i} className="stack tight">
                    <div className="row tight">
                      <input
                        aria-label={s.stepTitle(i + 1)}
                        placeholder={s.stepTitle(i + 1)}
                        value={st.title}
                        onChange={(x) => put({ title: x.target.value })}
                      />
                      <input
                        aria-label={s.stepPlayers(i + 1)}
                        placeholder={s.stepPlayers(i + 1)}
                        value={st.players}
                        onChange={(x) => put({ players: x.target.value })}
                      />
                      <button
                        type="button"
                        className="ghost danger"
                        aria-label={s.removeStep(i + 1)}
                        onClick={() => set({ steps: all.filter((_, k) => k !== i) })}
                      >
                        ×
                      </button>
                    </div>
                    <textarea
                      rows={2}
                      aria-label={s.stepDescription(i + 1)}
                      value={st.description}
                      onChange={(x) => put({ description: x.target.value })}
                    />
                  </div>
                );
              })}
              <div>
                <button
                  type="button"
                  onClick={() => set({ steps: [...stepsOf(e), { title: "", players: "", description: "" }] })}
                >
                  + {s.addStep}
                </button>
              </div>
            </fieldset>
          </div>
        </div>
        {aiTools && (
          <div className="row ai-tools">
            <label className="field grow">
              <span>{ai.change}</span>
              <input value={change} placeholder={ai.changeHint} onChange={(x) => setChange(x.target.value)} />
            </label>
            <button
              type="button"
              className="ai-button"
              disabled={aiBusy}
              onClick={() => void runAi(() => aiTools.replace(e, change))}
            >
              {aiBusy ? ai.thinking : ai.replace}
            </button>
            <button type="button" disabled={aiBusy} onClick={() => void runAi(() => aiTools.draw(e))}>
              {ai.drawAi}
            </button>
          </div>
        )}
        {error && (
          <p className="error" role="alert">
            {error}
          </p>
        )}
        {message && <p className="muted">{message}</p>}
        <div className="row spread">
          <button
            type="button"
            className="ghost"
            onClick={async () => {
              setError("");
              try {
                const d = await core.saveDrill(orgId, toDrillInput(e), e.drillId);
                setE({ ...e, drillId: d.id, drillVersion: d.version });
                setMessage(s.savedInLibrary);
                onLibrary();
              } catch (err) {
                setError((err as Error).message);
              }
            }}
          >
            {e.drillId ? s.updateLibrary : s.saveLibrary}
          </button>
          <div className="row">
            <button type="button" onClick={() => ref.current?.close()}>
              {it.cancel}
            </button>
            <button type="submit" className="primary">
              {s.apply}
            </button>
          </div>
        </div>
      </form>
      {drawing && (
        <DrawDialog
          board={exerciseBoard(e) ?? blankBoard(e.name)}
          onSave={(b) => {
            const { schema: _s, ...rest } = e;
            setE({ ...rest, board: b });
          }}
          onClose={() => setDrawing(false)}
        />
      )}
    </dialog>
  );
}

/**
 * The teams of the day. With `onChange` each player can be moved to another side or team (TrainMind's manual
 * changes), and every side shows its roles and left-footed players.
 */
function TeamsView({
  teams,
  players,
  labels,
  onChange,
}: {
  teams: readonly SessionTeam[];
  players: readonly Player[];
  labels?: readonly string[];
  onChange?: (teams: SessionTeam[]) => void;
}) {
  const name = (id: string) => {
    const p = players.find((x) => x.id === id);
    return p ? `${p.number !== null ? `${p.number} ` : ""}${playerName(p)}` : "—";
  };
  const slots: TeamSlot[] = teams.flatMap((_, k) => [
    { team: k, side: "A" as const },
    { team: k, side: "B" as const },
    { team: k, side: "goalkeepers" as const },
  ]);
  const slotName = (x: TeamSlot) =>
    `${labels?.[x.team] ?? s.teamName(x.team)} · ${x.side === "goalkeepers" ? s.goalkeepers : x.side}`;
  const side = (ids: readonly string[], here: TeamSlot, title: string) => (
    <div className="team-side">
      <p className="small">
        <b>{title}</b>
        {here.side !== "goalkeepers" && ids.length > 0 && (
          <span className="muted"> · {s.sideStats(sideStats(ids, players))}</span>
        )}
      </p>
      {onChange ? (
        <ul className="team-list">
          {ids.map((id) => (
            <li key={id}>
              <span>{name(id)}</span>
              <select
                aria-label={s.movePlayer(name(id))}
                value=""
                onChange={(e) => {
                  const to = slots[Number(e.target.value)];
                  if (to) onChange(moveInTeams(teams, id, to));
                }}
              >
                <option value="">↔</option>
                {slots.map((x, n) =>
                  x.team === here.team && x.side === here.side ? null : (
                    <option key={n} value={n}>
                      {slotName(x)}
                    </option>
                  ),
                )}
              </select>
            </li>
          ))}
        </ul>
      ) : (
        <p className="small">{ids.map(name).join(", ")}</p>
      )}
    </div>
  );
  return (
    <div className="teams">
      {teams.map((tm, k) => (
        <div key={k} className="team-box">
          <h4>{labels?.[k] ?? s.teamName(k)}</h4>
          {side(tm.sub.A, { team: k, side: "A" }, "A")}
          {side(tm.sub.B, { team: k, side: "B" }, "B")}
          {(tm.goalkeepers.length > 0 || onChange) &&
            side(tm.goalkeepers, { team: k, side: "goalkeepers" }, s.goalkeepers)}
        </div>
      ))}
    </div>
  );
}

export function SessionPanel({
  item,
  team,
  canEdit,
  onChange,
  onClose,
  week,
}: {
  item: WeekItem;
  team: Team;
  canEdit: boolean;
  onChange: () => void;
  onClose: () => void;
  /** The week of the session: tells whether it is the eve of the match (starters against reserves). */
  week?: WeekData | null;
}) {
  const [askConfirm, confirmDialog] = useConfirm();
  const [doc, setDoc] = useState<SessionDocV2>(() => readSessionDoc(item.session?.doc) ?? sessionDoc([]));
  const [gid, setGid] = useState("main");
  const [notice, setNotice] = useState("");
  const [focus, setFocus] = useState(item.session?.focus ?? "");
  const [error, setError] = useState("");
  const [drills, setDrills] = useState<Drill[]>([]);
  const [players, setPlayers] = useState<Player[]>([]);
  const [present, setPresent] = useState<Player[]>([]);
  // Who is out on the session's day (id → reason): the attendance starts filled in from it.
  const [outToday, setOutToday] = useState<ReadonlyMap<string, string> | undefined>(undefined);
  const [guests, setGuests] = useState<SessionGuest[]>([]);
  const [guestsVersion, setGuestsVersion] = useState(0);
  const [guestName, setGuestName] = useState("");
  const [guestPos, setGuestPos] = useState("");
  // Who trains with a limit today: «acciaccato», or back from an injury in the last 14 days (TrainMind).
  const [limited, setLimited] = useState<{ id: string; why: string }[]>([]);
  const [editing, setEditing] = useState<number | "new" | null>(null);
  const [details, setDetails] = useState<ReadonlySet<number>>(new Set());
  const [picking, setPicking] = useState(false);
  const [groups, setGroups] = useState(2);
  const [generating, setGenerating] = useState(false);
  const [timed, setTimed] = useState<Map<string, number>>(new Map());
  useEffect(() => {
    void core.listTimers(item.event.id).then(
      (list) => setTimed(timersOf(item.event.id, list)),
      () => setTimed(new Map()),
    );
  }, [item.event.id]);
  // F11: with the fitness or goalkeeping function only their group (the database checks it too).
  const { user } = useSession();
  const [scope, setScope] = useState<string[] | null>(null);
  useEffect(() => {
    void core
      .listMembers(team.orgId)
      .then((ms) => setScope(sessionScope(ms, team.id, user?.id ?? "local-user")))
      .catch(() => setScope(null));
  }, [team.orgId, team.id, user?.id]);
  const [ratings, setRatings] = useState<SessionRating[]>([]);
  const loadRatings = useCallback(
    () => core.listRatings([item.event.id]).then(setRatings, () => setRatings([])),
    [item.event.id],
  );
  useEffect(() => {
    void loadRatings();
  }, [loadRatings]);
  const realRpe = mean(item.rpes);
  const group: SessionGroup = doc.groups.find((g) => g.id === gid) ?? mainOf(doc);
  const items = group.items;
  const canPlanAll = canEdit && scope === null;
  const canPlanRpe = canEdit && (scope === null || scope.includes("recovery"));
  const canEditGroup = canEdit && (scope === null || scope.includes(group.kind));
  const total = items.reduce((a, e) => a + (e.minutes || 0), 0);
  const members = groupMembers(
    doc,
    present.map((p) => p.id),
  );
  const mainPlayers = present.filter((p) => (members.get("main") ?? []).includes(p.id));
  // The eve of the match (last training before it): the line-up saved in Squad gives starters against reserves.
  const [eve, setEve] = useState<{ lineup: LineupDoc | null; opponentSystem: string | null } | null>(null);
  useEffect(() => {
    const match = week?.items.find((i) => i.event.kind === "match");
    const days = week?.items.filter((i) => i.event.kind === "training").map((i) => i.day) ?? [];
    if (!week || !match || !isMatchEve(item.day, days, match.day)) {
      setEve(null);
      return;
    }
    let live = true;
    void Promise.all([
      core.getLineup(match.event.id).catch(() => null),
      core.listTrainWeeks(team.id, week.monday, week.monday).catch(() => []),
    ]).then(([lineup, plans]) => {
      if (live) setEve({ lineup, opponentSystem: plans[0]?.plan.opponentSystem || null });
    });
    return () => {
      live = false;
    };
  }, [week, item.day, team.id]);
  // How the exercises went: shown from the session's day on, saved beside the session (sessions.outcome).
  const held = localParts(item.event.startsAt).date <= today();
  const canRate = canEdit;
  const [outcome, setOutcome] = useState<SessionOutcome>(() => item.session?.outcome ?? { items: {} });
  const rate = async (key: string, o: ExerciseOutcome) => {
    const items = { ...outcome.items };
    if (o.done === false || o.rating) items[key] = o;
    else delete items[key];
    const next = { items };
    setOutcome(next);
    try {
      await core.saveSessionOutcome(item.event.id, next);
      onChange();
    } catch (e) {
      setError((e as Error).message);
    }
  };
  const startersLabels =
    !!eve?.lineup && doc.teams?.length === 2 && doc.teams[0]!.ids.every((id) => eve.lineup!.slots.includes(id));

  const loadDrills = useCallback(() => core.listDrills(team.orgId).then(setDrills, () => setDrills([])), [team.orgId]);
  const [suggestBase, setSuggestBase] = useState<
    | (Omit<SuggestInput["context"], "present" | "md"> & {
        names: Map<string, string>;
      })
    | null
  >(null);
  useEffect(() => {
    const day = localParts(item.event.startsAt).date;
    void (async () => {
      const data = await loadSeasonData(team);
      const { cycle } = seasonAt(data, day);
      const ids = (xs: Exercise[]) => [...new Set(xs.map((x) => x.drillId).filter((x): x is string => !!x))];
      const [twoWeeks, week, analyses] = await Promise.all([
        exercisesBetween(team, addDays(day, -14), addDays(day, -1)),
        exercisesBetween(team, mondayOf(day), addDays(day, -1)),
        // Principles with problems in the last analysed match (Trama Match): +3 in the suggestions.
        core.listMatchAnalyses(team.id, 6).catch(() => []),
      ]);
      setSuggestBase({
        cyclePrinciples: cycle?.principles ?? [],
        modelPrinciples: data.principles.map((p) => p.id),
        category: team.category,
        usedLastTwoWeeks: ids(twoWeeks),
        usedThisWeek: ids(week),
        matchProblems: matchProblems(analyses.filter((a) => a.playedOn <= day)),
        names: new Map(data.principles.map((p) => [p.id, p.name])),
      });
    })().catch(() => setSuggestBase(null));
  }, [team, item.event.startsAt]);
  const suggest = useMemo<SuggestInput | null>(() => {
    if (!suggestBase) return null;
    const { names, ...rest } = suggestBase;
    return {
      context: { ...rest, md: mdOffset(item.session?.md), present: present.length },
      principleName: (id) => names.get(id) ?? "—",
    };
  }, [suggestBase, item.session?.md, present.length]);
  useEffect(() => {
    void loadDrills();
    void (async () => {
      const ps = await core.listPlayers(team.id);
      const day = localParts(item.event.startsAt).date;
      const [att, av, around, gs] = await Promise.all([
        core.listAttendance(item.event.id),
        core.listAvailability(ps.map((p) => p.id)),
        // Trainings and matches before the session: an absence without end date holds only for its training.
        core.listEvents(team.id, localIso(addDays(day, -42), "00:00"), localIso(addDays(day, 1), "00:00")),
        core.listGuests([item.event.id]).catch(() => []),
      ]);
      const guestPlayers = gs.map((g) => guestPlayer(g, team.id));
      setGuests(gs);
      setPlayers([...ps, ...guestPlayers]);
      const here = att.filter((a) => a.status === "present" || a.status === "late").map((a) => a.playerId);
      const out = outOn(av, day, around);
      setOutToday(out);
      const back = recentlyBack(av, day);
      const doubtful = new Set(
        av
          .filter((r) => r.status === "doubtful" && r.fromDate <= day && (!r.toDate || r.toDate >= day))
          .map((r) => r.playerId),
      );
      const squadHere = here.length ? ps.filter((p) => here.includes(p.id)) : ps.filter((p) => !out.has(p.id));
      setPresent([...squadHere, ...guestPlayers]);
      setLimited(
        squadHere.flatMap((p) =>
          doubtful.has(p.id)
            ? [{ id: p.id, why: s.doubtful }]
            : back.has(p.id)
              ? [{ id: p.id, why: s.backOn(shortDay(back.get(p.id)!)) }]
              : [],
        ),
      );
    })().catch((e: Error) => setError(e.message));
  }, [team.id, item.event.id, item.event.startsAt, loadDrills, guestsVersion]);

  const save = async (next: SessionDocV2, patch: { focus?: string; plannedRpe?: number | null } = {}) => {
    setError("");
    setDoc(next);
    try {
      await core.saveSession(item.event.id, {
        md: (item.session?.md ?? null) as SessionInput["md"],
        plannedRpe: patch.plannedRpe !== undefined ? patch.plannedRpe : (item.session?.plannedRpe ?? null),
        focus: (patch.focus ?? focus) || null,
        doc: next as unknown as SessionInput["doc"],
      });
      onChange();
    } catch (err) {
      setError((err as Error).message);
    }
  };
  // The AI on single pieces (parity with TrainMind): who is in this group today, texts without names.
  const inGroup = present.filter((p) => (members.get(group.id) ?? []).includes(p.id));
  const keepers = inGroup.filter((p) => roleOf(p.positions) === "GK").length;
  const where = () => ai.where(item.session?.md ?? "", group.name, inGroup.length - keepers, keepers, focus);
  const aiCtx = () => aiContext(team, mondayOf(localParts(item.event.startsAt).date));
  const clean = (text: string) => scrubNames(text, players);
  const aiTools = {
    replace: async (e: Exercise, change: string): Promise<Exercise> => {
      const [ctx, lib] = await Promise.all([aiCtx(), core.listDrills(team.orgId).catch(() => [])]);
      const draft = await proposeExercise(team.id, ctx, clean(ai.replaceRequest(where(), describeExercise(e), change)));
      return { ...draftExercise(draft, lib), ...(e.id ? { id: e.id } : {}) };
    },
    draw: async (e: Exercise): Promise<Exercise> =>
      withDrawing(e, await drawExercise(team.id, await aiCtx(), clean(describeExercise(e)))),
  };
  const [ask, setAsk] = useState("");
  const [aiWork, setAiWork] = useState<"new" | "adapt" | null>(null);
  const runGroupAi = async (kind: "new" | "adapt") => {
    setError("");
    setAiWork(kind);
    try {
      const [ctx, lib] = await Promise.all([aiCtx(), core.listDrills(team.orgId).catch(() => [])]);
      if (kind === "new") {
        const draft = await proposeExercise(
          team.id,
          ctx,
          clean(ai.newRequest(where(), ask, items.map((x) => `${x.name} (${x.minutes}′)`).join(", "))),
        );
        await save(withItems([...items, draftExercise(draft, lib)]));
        setAsk("");
      } else {
        const draft = await adaptSession(
          team.id,
          ctx,
          clean(ai.adaptRequest(where(), items.map((x, i) => `${i + 1}. ${describeExercise(x)}`).join("\n"))),
        );
        if (!(await askConfirm(ai.adaptConfirm, { action: it.ui.replace }))) return;
        await save(withItems(draft.exercises.map((x) => draftExercise(x, lib))));
      }
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setAiWork(null);
    }
  };
  const withGroups = (groups: SessionGroup[]) => sessionDocOf(groups, doc.notes, doc.teams);
  const withItems = (next: Exercise[]) =>
    withGroups(doc.groups.map((g) => (g.id === group.id ? { ...g, items: next } : g)));
  const setGroup = (patch: Partial<SessionGroup>) =>
    void save(withGroups(doc.groups.map((g) => (g.id === group.id ? { ...g, ...patch } : g))));
  const move = (k: number, by: number) => {
    const next = [...items];
    const [x] = next.splice(k, 1);
    next.splice(k + by, 0, x!);
    void save(withItems(next));
  };
  const addGroup = (kind: GroupKind) => {
    const id = `g${Date.now().toString(36)}`;
    void save(withGroups([...doc.groups, { id, name: s.groupKinds[kind], kind, playerIds: [], items: [] }]));
    setGid(id);
  };
  const propose = async () => {
    setError("");
    setNotice("");
    try {
      const input = await groupInputs(team, item.event, present);
      const r = proposeGroups(input.players, input.staff, {
        recovery: s.groupKinds.recovery,
        goalkeepers: s.groupKinds.goalkeepers,
      });
      // Proposed groups replace those of the same kind; their exercises are kept.
      const kept = doc.groups.filter((g) => !r.groups.some((x) => x.kind === g.kind));
      const merged = [
        ...kept,
        ...r.groups.map((x) => ({ ...x, items: doc.groups.find((g) => g.kind === x.kind)?.items ?? [] })),
      ];
      await save(withGroups(merged));
      const who = (id: string) => present.find((p) => p.id === id);
      setNotice(
        [
          r.groups.length
            ? s.proposed(r.groups.map((g) => `${g.name} ${(g.playerIds as string[]).length}`).join(", "))
            : s.noProposal,
          ...r.warnings.map((w) =>
            s.alone(
              w.group === "recovery" ? s.groupKinds.recovery : s.groupKinds.goalkeepers,
              who(w.playerId) ? playerName(who(w.playerId)!) : "—",
            ),
          ),
        ].join(" "),
      );
    } catch (err) {
      setError((err as Error).message);
    }
  };

  return (
    <section className="panel stack" aria-label={t.session}>
      <div className="row between">
        <h2>
          {item.session?.md && (
            <span className={`md-chip ${MD_INFO[item.session.md as keyof typeof MD_INFO]?.kind ?? ""}`}>
              {item.session.md}
            </span>
          )}{" "}
          {item.event.title ?? t.session}
        </h2>
        {/* Always in the corner of the sticky header, on a phone too (22/11: «non ho modo di chiudere»). */}
        <button className="sheet-close" onClick={onClose} aria-label={t.close} title={`${t.close} (Esc)`}>
          ✕
        </button>
      </div>
      <div className="row sheet-actions">
        {canPlanAll && (
          <ShareButton
            kind="session"
            targetId={item.event.id}
            label={it.modules.train.share.shareSession}
            options={[
              { value: "", label: it.modules.train.share.allGroups },
              ...doc.groups.map((g) => ({ value: g.id, label: g.name })),
            ]}
          />
        )}
        <a className="button" href={`#/settimana/campo/${item.event.id}`}>
          {it.modules.train.field.open}
        </a>
        <a className="button" href={`#/settimana/stampa/${item.event.id}`}>
          {s.print}
        </a>
        {canPlanAll && week && (
          <>
            <select
              aria-label={s.moveTo}
              value=""
              onChange={(e) => {
                const day = Number(e.target.value) as Weekday;
                if (e.target.value === "") return;
                void moveSession(item, week, day).then(onChange, (err: Error) => setError(err.message));
              }}
            >
              <option value="">{s.moveTo}</option>
              {freeDays(week, item.day, false).map((d) => (
                <option key={d} value={d}>
                  {t.days[d]} {week.md[d] ?? ""}
                </option>
              ))}
            </select>
            <select
              aria-label={s.duplicateTo}
              value=""
              onChange={(e) => {
                if (e.target.value === "") return;
                const day = Number(e.target.value) as Weekday;
                void duplicateSession(team, item, week, day).then(
                  () => {
                    setNotice(s.duplicated(t.days[day] ?? ""));
                    onChange();
                  },
                  (err: Error) => setError(err.message),
                );
              }}
            >
              <option value="">{s.duplicateTo}</option>
              {freeDays(week, item.day, true).map((d) => (
                <option key={d} value={d}>
                  {t.days[d]} {week.md[d] ?? ""}
                </option>
              ))}
            </select>
          </>
        )}
      </div>
      <div className="row">
        <label className="field grow">
          <span>{t.focus}</span>
          <input
            value={focus}
            maxLength={500}
            disabled={!canPlanAll}
            onChange={(e) => setFocus(e.target.value)}
            onBlur={() => focus !== (item.session?.focus ?? "") && void save(doc, { focus })}
          />
        </label>
        <label className="field small">
          <span>{t.plannedRpe}</span>
          <select
            value={item.session?.plannedRpe ?? ""}
            disabled={!canPlanRpe}
            onChange={(e) => void save(doc, { plannedRpe: e.target.value ? Number(e.target.value) : null })}
          >
            <option value="">—</option>
            {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((n) => (
              <option key={n} value={n}>
                {n}
              </option>
            ))}
          </select>
        </label>
      </div>
      <p className="muted">
        {t.realRpe}: {realRpe ?? "—"} · {t.present(item.present)} · {s.total(total, item.event.durationMin)}
      </p>
      {/* Attendance and RPE near the top (TrainMind's «Presenze e RPE»), open from the session's day on until saved. */}
      <details className="attendance-box" open={!item.present && localParts(item.event.startsAt).date <= today()}>
        <summary>
          {it.calendar.attendanceRpe} · {t.present(item.present)}
        </summary>
        {outToday && (
          <AttendancePanel event={item.event} players={players} onSaved={onChange} embedded unavailable={outToday} />
        )}
      </details>

      <div className="row between">
        <div className="modes" role="tablist" aria-label={s.groupsTab}>
          {doc.groups.map((g) => (
            <button
              key={g.id}
              role="tab"
              aria-selected={g.id === group.id}
              className={g.id === group.id ? "on" : ""}
              onClick={() => setGid(g.id)}
            >
              {g.name} {members.get(g.id)?.length ?? 0}
            </button>
          ))}
        </div>
        {canPlanAll && (
          <div className="row tight">
            <button onClick={() => void propose()}>{s.proposeGroups}</button>
            {doc.groups.length <= MAX_EXTRA_GROUPS && (
              <select
                aria-label={s.addGroup}
                value=""
                onChange={(e) => e.target.value && addGroup(e.target.value as GroupKind)}
              >
                <option value="">+ {s.addGroup}</option>
                {(["recovery", "goalkeepers", "individual", "other"] as const).map((k) => (
                  <option key={k} value={k}>
                    {s.groupKinds[k]}
                  </option>
                ))}
              </select>
            )}
          </div>
        )}
      </div>
      {notice && <p className="notice">{notice}</p>}
      {group.id !== "main" && (
        <div className="stack tight group-edit">
          <div className="row">
            <label className="field grow">
              <span>{s.groupName}</span>
              <input
                disabled={!canEditGroup}
                defaultValue={group.name}
                key={group.id}
                maxLength={40}
                onBlur={(e) =>
                  e.target.value.trim() && e.target.value !== group.name && setGroup({ name: e.target.value.trim() })
                }
              />
            </label>
            {canEditGroup && (
              <button
                className="ghost danger"
                onClick={async () => {
                  if (!(await askConfirm(s.confirmRemoveGroup(group.name), { action: it.ui.remove, danger: true })))
                    return;
                  setGid("main");
                  void save(withGroups(doc.groups.filter((g) => g.id !== group.id)));
                }}
              >
                {s.removeGroup}
              </button>
            )}
          </div>
          <fieldset className="days-pick">
            <legend>{s.groupPlayers}</legend>
            {present.map((p) => {
              const ids = Array.isArray(group.playerIds) ? group.playerIds : [];
              return (
                <label key={p.id} className="check">
                  <input
                    type="checkbox"
                    disabled={!canEditGroup}
                    checked={ids.includes(p.id)}
                    onChange={(e) =>
                      setGroup({ playerIds: e.target.checked ? [...ids, p.id] : ids.filter((x) => x !== p.id) })
                    }
                  />
                  {playerName(p)}
                </label>
              );
            })}
          </fieldset>
        </div>
      )}
      <h3>{t.exercises}</h3>
      {!items.length && <p className="muted">{s.empty}</p>}
      <ol className="exercise-list">
        {items.map((e, k) => (
          <li key={k} className={`exercise-row${details.has(k) ? " tu-wrap" : ""}`}>
            <Preview exercise={e} />
            <div className="stack tight grow">
              <span>
                <span className="muted">{phaseName(String(e.phase))}</span> <b>{e.name}</b>{" "}
                <span className="muted">{t.minutes(e.minutes)}</span>
                {e.id && timed.has(`${group.id}:${e.id}`) && (
                  <span className="badge">{s.realTime(Math.round(timed.get(`${group.id}:${e.id}`)! / 60))}</span>
                )}
                {newerInLibrary(e, drills) && <span className="badge">{s.updated}</span>}
              </span>
              {e.players && <span className="muted small">{e.players}</span>}
              {e.description && !details.has(k) && <span className="small clamp">{e.description}</span>}
              <button
                className="ghost small tu-self-start"
                aria-expanded={details.has(k)}
                onClick={() =>
                  setDetails((d) => {
                    const n = new Set(d);
                    if (!n.delete(k)) n.add(k);
                    return n;
                  })
                }
              >
                {details.has(k) ? s.hideDetails : s.details}
              </button>
              {held &&
                e.id &&
                (() => {
                  // After the session (TrainMind's «Dopo»): done or skipped, and how it went.
                  const key = `${group.id}:${e.id}`;
                  const o = outcome.items[key] ?? {};
                  return (
                    <div className="row tight exercise-outcome">
                      <label className="row tight small">
                        <input
                          type="checkbox"
                          checked={o.done !== false}
                          disabled={!canRate}
                          onChange={(x) => void rate(key, { ...o, done: x.target.checked })}
                        />
                        {s.done}
                      </label>
                      {(["good", "review"] as const).map((r) => (
                        <button
                          key={r}
                          className={`ghost small${o.rating === r ? " on" : ""}`}
                          aria-pressed={o.rating === r}
                          disabled={!canRate}
                          onClick={() => {
                            const { rating: _r, ...rest } = o;
                            void rate(key, o.rating === r ? rest : { ...o, rating: r });
                          }}
                        >
                          {s.ratings[r]}
                        </button>
                      ))}
                    </div>
                  );
                })()}
            </div>
            {canEditGroup && (
              <div className="row tight">
                <button className="ghost" aria-label={s.up} disabled={k === 0} onClick={() => move(k, -1)}>
                  ↑
                </button>
                <button
                  className="ghost"
                  aria-label={s.down}
                  disabled={k === items.length - 1}
                  onClick={() => move(k, 1)}
                >
                  ↓
                </button>
                <button onClick={() => setEditing(k)}>{s.edit}</button>
                <button
                  className="ghost danger"
                  aria-label={s.remove(e.name)}
                  onClick={() => void save(withItems(items.filter((_, i) => i !== k)))}
                >
                  ✕
                </button>
              </div>
            )}
            {details.has(k) && <ExerciseDetails exercise={e} />}
          </li>
        ))}
      </ol>
      {canEditGroup && (
        <div className="row">
          <button onClick={() => setPicking(true)}>+ {s.add}</button>
          <button
            className="ai-button"
            disabled={generating}
            onClick={async () => {
              setError("");
              setGenerating(true);
              try {
                const day = localParts(item.event.startsAt).date;
                const [ctx, lib] = await Promise.all([
                  aiContext(team, mondayOf(day)),
                  core.listDrills(team.orgId).catch(() => []),
                ]);
                const draft = await proposeSession(
                  team.id,
                  ctx,
                  ai.sessionRequest(item.session?.md ?? "", item.event.durationMin ?? 90, focus),
                );
                if (items.length && !(await askConfirm(ai.replaceItems, { action: it.ui.replace }))) return;
                if (!focus && draft.focus) setFocus(draft.focus);
                await save(
                  withItems(draft.exercises.map((e) => draftExercise(e, lib))),
                  focus ? {} : { focus: draft.focus },
                );
              } catch (err) {
                setError((err as Error).message);
              } finally {
                setGenerating(false);
              }
            }}
          >
            {generating ? ai.thinking : ai.generateSession}
          </button>
          {items.length > 0 && (
            <button disabled={aiWork !== null} onClick={() => void runGroupAi("adapt")}>
              {aiWork === "adapt" ? ai.thinking : ai.adapt}
            </button>
          )}
        </div>
      )}
      {canEditGroup && (
        <form
          className="row ai-tools"
          onSubmit={(x) => {
            x.preventDefault();
            void runGroupAi("new");
          }}
        >
          <label className="field grow">
            <span>{ai.askExercise}</span>
            <input value={ask} placeholder={ai.askExerciseHint} onChange={(x) => setAsk(x.target.value)} />
          </label>
          <button type="submit" className="ai-button" disabled={aiWork !== null}>
            {aiWork === "new" ? ai.thinking : ai.newExercise}
          </button>
        </form>
      )}

      <label className="field">
        <span>{s.notes}</span>
        <textarea
          rows={2}
          disabled={!canPlanAll}
          defaultValue={doc.notes ?? ""}
          onBlur={(e) =>
            e.target.value !== (doc.notes ?? "") && void save(sessionDocOf(doc.groups, e.target.value, doc.teams))
          }
        />
      </label>

      <h3>{s.quickRatings}</h3>
      <p className="muted">{s.quickRatingsHint}</p>
      <ul className="ratings">
        {present
          .filter((p) => !guests.some((g) => g.id === p.id))
          .map((p) => {
            const mine = ratings.find((r) => r.playerId === p.id);
            return (
              <li key={p.id} className="row tight">
                <span className="grow">{playerName(p)}</span>
                {([1, 2, 3] as const).map((v) => (
                  <button
                    key={v}
                    className={mine?.value === v ? "on" : ""}
                    aria-pressed={mine?.value === v}
                    aria-label={s.rateAs(playerName(p), s.rateValues[v - 1]!)}
                    disabled={!canEdit}
                    onClick={async () => {
                      try {
                        await core.rate(item.event.id, p.id, mine?.value === v ? null : v, mine?.principleId ?? null);
                        await loadRatings();
                      } catch (err) {
                        setError((err as Error).message);
                      }
                    }}
                  >
                    {s.rateValues[v - 1]}
                  </button>
                ))}
                {mine && suggestBase && suggestBase.names.size > 0 && (
                  <select
                    aria-label={s.ratePrinciple(playerName(p))}
                    disabled={!canEdit}
                    value={mine.principleId ?? ""}
                    onChange={async (e) => {
                      await core.rate(item.event.id, p.id, mine.value as 1 | 2 | 3, e.target.value || null);
                      await loadRatings();
                    }}
                  >
                    <option value="">{s.noPrinciple}</option>
                    {[...suggestBase.names].map(([id, name]) => (
                      <option key={id} value={id}>
                        {name}
                      </option>
                    ))}
                  </select>
                )}
              </li>
            );
          })}
      </ul>

      {limited.length > 0 && (
        <p className="notice">
          <b>{s.limited}:</b>{" "}
          {limited.map((l) => `${playerName(players.find((p) => p.id === l.id)!)} (${l.why})`).join(", ")}
        </p>
      )}
      <h3>{s.guests}</h3>
      <p className="muted small">{s.guestsHint}</p>
      {guests.length > 0 && (
        <ul className="guests">
          {guests.map((g) => (
            <li key={g.id} className="row tight">
              <span className="grow">
                {g.name}
                {g.positions.length ? <span className="muted"> · {g.positions.join(", ")}</span> : null}
              </span>
              {canPlanAll && (
                <button
                  className="ghost danger"
                  aria-label={s.removeGuest(g.name)}
                  onClick={async () => {
                    try {
                      await core.removeGuest(g.id);
                      setGuestsVersion((v) => v + 1);
                    } catch (err) {
                      setError((err as Error).message);
                    }
                  }}
                >
                  ✕
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
      {canPlanAll && (
        <form
          className="row"
          onSubmit={async (e) => {
            e.preventDefault();
            try {
              await core.addGuest(item.event.id, { name: guestName, positions: guestPos ? [guestPos] : [] });
              setGuestName("");
              setGuestPos("");
              setGuestsVersion((v) => v + 1);
            } catch (err) {
              setError((err as Error).message);
            }
          }}
        >
          <label className="field">
            <span>{s.guestName}</span>
            <input
              value={guestName}
              maxLength={80}
              placeholder={s.guestNameHint}
              onChange={(e) => setGuestName(e.target.value)}
            />
          </label>
          <label className="field small">
            <span>{s.guestPosition}</span>
            <select value={guestPos} onChange={(e) => setGuestPos(e.target.value)}>
              <option value="">—</option>
              {ALL_POSITIONS.map((x) => (
                <option key={x} value={x}>
                  {x}
                </option>
              ))}
            </select>
          </label>
          <button type="submit" disabled={!guestName.trim()}>
            + {s.addGuest}
          </button>
        </form>
      )}

      <h3>{s.teams}</h3>
      <p className="muted">{s.teamsHint(mainPlayers.length)}</p>
      {canPlanAll && (
        <div className="row">
          <label className="field small">
            <span>{s.groups}</span>
            <select value={groups} onChange={(e) => setGroups(Number(e.target.value))}>
              {[2, 3, 4].map((n) => (
                <option key={n} value={n}>
                  {n}
                </option>
              ))}
            </select>
          </label>
          <button
            disabled={mainPlayers.length < 2}
            onClick={() =>
              void save(
                sessionDocOf(
                  doc.groups,
                  doc.notes,
                  sessionTeams(mainPlayers, groups, mainOf(doc).items, Date.now() % 100000),
                ),
              )
            }
          >
            {doc.teams ? s.reshuffle : s.propose}
          </button>
          {doc.teams && (
            <button className="ghost" onClick={() => void save(sessionDocOf(doc.groups, doc.notes))}>
              {s.clearTeams}
            </button>
          )}
        </div>
      )}
      {canPlanAll && eve && (
        <div className="row">
          <button
            disabled={!eve.lineup}
            onClick={() =>
              eve.lineup &&
              void save(
                sessionDocOf(
                  doc.groups,
                  doc.notes,
                  startersTeams(mainPlayers, eve.lineup, eve.opponentSystem, Date.now() % 100000),
                ),
              )
            }
          >
            {s.startersVsReserves}
          </button>
          {!eve.lineup && <span className="muted small">{s.startersNeedLineup}</span>}
        </div>
      )}
      {doc.teams && (
        <TeamsView
          teams={doc.teams}
          players={players}
          {...(startersLabels ? { labels: [s.starters, s.reserves] } : {})}
          {...(canPlanAll
            ? { onChange: (teams: SessionTeam[]) => void save(sessionDocOf(doc.groups, doc.notes, teams)) }
            : {})}
        />
      )}

      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      {canPlanAll && (
        <div className="row end">
          <button
            className="ghost danger"
            onClick={async () => {
              if (!(await askConfirm(t.confirmDelete, { action: it.ui.remove, danger: true }))) return;
              try {
                await core.deleteEvent(item.event.id);
                onClose();
                onChange();
              } catch (err) {
                setError((err as Error).message);
              }
            }}
          >
            {t.deleteSession}
          </button>
        </div>
      )}
      {picking && (
        <LibraryDialog
          drills={drills}
          suggest={suggest}
          onClose={() => setPicking(false)}
          onPick={(e) => {
            setPicking(false);
            void save(withItems([...items, e]));
          }}
        />
      )}
      {editing !== null && editing !== "new" && items[editing] && (
        <ExerciseDialog
          exercise={items[editing]!}
          drills={drills}
          orgId={team.orgId}
          onLibrary={loadDrills}
          onClose={() => setEditing(null)}
          onSave={(e) => void save(withItems(items.map((x, i) => (i === editing ? e : x))))}
          {...(canEditGroup ? { aiTools } : {})}
        />
      )}
      {confirmDialog}
    </section>
  );
}
