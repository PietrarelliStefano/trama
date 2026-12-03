/**
 * One session of the week, as TrainMind's session (23/11): three tabs. «Scheda» reads it (exercises with the
 * drawing and every text, the teams of the day); «Modifica» works on a copy saved with «Salva» and dropped with
 * «Annulla» (day, type, length, title, goal, planned RPE, groups, exercises, library, AI); «Dopo la seduta» has
 * the state («Svolta»), attendance and RPE, how each exercise went, «Salva in libreria», notes, quick ratings
 * and guests. Saving a session as held puts its exercises in the library (TrainMind's `saveToLibrary`).
 */
import {
  AiButton,
  ButtonLink,
  Chip,
  Menu,
  SaveIndicator,
  Section,
  Select,
  Tabs,
  useConfirm,
  useConflict,
  useToast,
  type DayKind,
} from "@trama/ui";
import { AttendancePanel } from "../../team/Calendar";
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
  type TrainSession,
} from "@trama/core-data";
import { playerName } from "@trama/core-data";
import {
  addDays,
  MD_INFO,
  mdOffset,
  mondayOf,
  readSessionDoc,
  sessionDoc,
  type Exercise,
  type SessionDoc,
  type SessionGroup,
  type GroupKind,
  groupMembers,
  mainOf,
  MAX_EXTRA_GROUPS,
  proposeGroups,
  sessionDocOf,
  type SessionTeam,
  type TrainProfile,
  type Weekday,
  matchProblems,
} from "@trama/method";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { saveOrAsk } from "../../conflicts";
import { useReloadOnReturn } from "../../saveOnLeave";
import { it } from "../../it";
import { core } from "../../store";
import { localIso, localParts } from "../../team/dates";
import {
  isTeamGame,
  sameNameDrill,
  sessionTeams,
  startersTeams,
  teamsLine,
  teamsMode,
  teamsSystems,
  toDrillInput,
} from "./exercises";
import { spaceCheck } from "./space";
import { useSession } from "../../session";
import { groupInputs, sessionScope } from "./groups";
import { SessionClips } from "../../players/SessionClips";
import { ShareButton } from "./ShareButton";
import { adaptSession, drawExercise, proposeExercise, proposeSession } from "./ai/aiClient";
import { useAi } from "../../rights";
import { aiContext, scrubNames } from "./ai/context";
import { describeExercise, draftExercise, withDrawing } from "./ai/drafts";
import { ALL_POSITIONS, isMatchEve, roleOf } from "@trama/lineup";
import { exercisesBetween, loadSeasonData, seasonAt } from "./season";
import { timersOf, type WeekData, type WeekItem } from "./week";
import { duplicateSession } from "./weekTools";
import { ExerciseList } from "./session/ExerciseList";
import { ExerciseDetails, ExerciseFullscreen } from "./ExerciseView";
import { ExerciseDialog } from "./session/ExerciseDetail";
import { LibraryDialog } from "./session/LibraryDialog";
import { TeamsPanel } from "./session/TeamsPanel";
import { freeDays, type SuggestInput } from "./session/parts";

const t = it.modules.train;
const s = it.modules.train.sessionEdit;

export type SessionTab = "sheet" | "edit" | "after";
/** The session's data that «Modifica» changes besides its document (TrainMind's «Giorno, Tipo, Durata, Titolo»). */
interface SessionMeta {
  title: string;
  minutes: number;
  md: string | null;
  plannedRpe: number | null;
  focus: string;
  day: Weekday;
}
const MD_TYPES = ["MD+1", "MD+2", "MD+3", "MD-3", "MD-2", "MD-1"] as const;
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
const mean = (xs: number[]) => (xs.length ? Math.round((xs.reduce((a, b) => a + b, 0) / xs.length) * 10) / 10 : null);
export function SessionPanel({
  item,
  team,
  canEdit,
  onChange,
  onClose,
  week,
  page = false,
  startTab = "sheet",
  fresh = false,
}: {
  item: WeekItem;
  team: Team;
  canEdit: boolean;
  onChange: () => void;
  onClose: () => void;
  /** The week of the session: tells whether it is the eve of the match (starters against reserves). */
  week?: WeekData | null;
  /** On its own page (`#/settimana/seduta/<id>`): the page has the title and «Torna alla settimana». */
  page?: boolean;
  /** The tab it opens on: a new session opens on «Modifica», as in TrainMind. */
  startTab?: SessionTab;
  /** Just created by «+ Seduta»: «Annulla» before any «Salva» removes it (TrainMind keeps a draft). */
  fresh?: boolean;
}) {
  const [askConfirm, confirmDialog] = useConfirm();
  const [askConflict, conflictDialog] = useConflict();
  // C2: the version of the stored session (null = never saved), passed to every save.
  const version = useRef<number | null>(item.session?.version ?? null);
  // «Modifica» works on a copy (`doc`, `meta`); `saved` and `savedMeta` are what is stored.
  const [doc, setDoc] = useState<SessionDoc>(() => readSessionDoc(item.session?.doc) ?? sessionDoc([]));
  const [saved, setSaved] = useState<SessionDoc>(() => readSessionDoc(item.session?.doc) ?? sessionDoc([]));
  const metaOf = (): SessionMeta => ({
    title: item.event.title ?? "",
    minutes: item.event.durationMin ?? 90,
    md: item.session?.md ?? null,
    plannedRpe: item.session?.plannedRpe ?? null,
    focus: item.session?.focus ?? "",
    day: item.day,
  });
  const [meta, setMeta] = useState<SessionMeta>(metaOf);
  const [savedMeta, setSavedMeta] = useState<SessionMeta>(metaOf);
  const [everSaved, setEverSaved] = useState(!fresh);
  const dirty = JSON.stringify(doc) !== JSON.stringify(saved) || JSON.stringify(meta) !== JSON.stringify(savedMeta);
  const [tab, setTab] = useState<SessionTab>(startTab);
  const focus = meta.focus;
  const setFocus = (v: string) => setMeta((m) => ({ ...m, focus: v }));
  const [full, setFull] = useState<number | null>(null);
  // The team's space ranges (Train › Metodo): m² per player in the sheet, as TrainMind's badge.
  const [spaces, setSpaces] = useState<TrainProfile["spaces"] | undefined>(undefined);
  // Systems the teams of the day are balanced and checked on: the week's match system and the team's (TrainMind).
  const [systemsOf, setSystemsOf] = useState<{ matchSystem: string | null; teamSystems: string[] }>({
    matchSystem: null,
    teamSystems: [],
  });
  useEffect(() => {
    const monday = week?.monday ?? mondayOf(localParts(item.event.startsAt).date);
    void Promise.all([
      core.getTrainProfile(team.id).catch(() => null),
      core.listTrainWeeks(team.id, monday, monday).catch(() => []),
    ]).then(([p, plans]) => {
      setSpaces(p?.spaces);
      setSystemsOf({
        matchSystem: plans[0]?.plan.matchSystem || null,
        teamSystems: (p?.systems ?? []).map((x) => x.name).filter(Boolean),
      });
    });
  }, [team.id, week?.monday, item.event.startsAt]);
  // «Sostituisci dalla libreria»: the exercise being replaced keeps its minutes, phase and place.
  const [replacing, setReplacing] = useState<number | null>(null);
  const [gid, setGid] = useState("main");
  const [notice, setNotice] = useState("");
  // E4: a save is told by the dot «Salvato alle…» (as in the board), what else happened by a toast.
  const [savedAt, setSavedAt] = useState<Date | null>(null);
  const toast = useToast();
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
  const savedItems = (saved.groups.find((g) => g.id === gid) ?? mainOf(saved)).items;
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
  // How the exercises went, saved beside the session (sessions.outcome) from «Dopo la seduta».
  const canRate = canEdit;
  const [outcome, setOutcome] = useState<SessionOutcome>(() => item.session?.outcome ?? { items: {} });
  // «Dopo la seduta» is also saved with its own «Salva»: state, exercises done and rated, library, notes.
  const [after, setAfter] = useState<SessionOutcome>(() => item.session?.outcome ?? { items: {} });
  const [afterNotes, setAfterNotes] = useState(saved.notes ?? "");
  const libraryKeys = (d: SessionDoc) =>
    new Set(
      d.groups.flatMap((g) =>
        g.items.filter((e) => e.id && !e.drillId && e.phase !== "attivazione").map((e) => `${g.id}:${e.id}`),
      ),
    );
  const [toLibrary, setToLibrary] = useState<ReadonlySet<string>>(() => libraryKeys(saved));
  const rate = (key: string, o: ExerciseOutcome) => {
    setAfter((a) => {
      const items = { ...a.items };
      if (o.done === false || o.rating) items[key] = o;
      else delete items[key];
      return { ...a, items };
    });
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

  /** A change in «Modifica»: on the copy, stored only with «Salva». */
  const save = async (next: SessionDoc, patch: Partial<SessionMeta> = {}) => {
    setError("");
    setDoc(next);
    if (Object.keys(patch).length) setMeta((m) => ({ ...m, ...patch }));
  };
  /** What is stored now in place of the copy and of what was read (C2: «Ricarica», back to the page). */
  const applyStored = (stored: TrainSession | undefined, base: SessionMeta) => {
    const d = readSessionDoc(stored?.doc) ?? sessionDoc([]);
    const m = { ...base, md: stored?.md ?? null, plannedRpe: stored?.plannedRpe ?? null, focus: stored?.focus ?? "" };
    version.current = stored?.version ?? null;
    setSaved(d);
    setDoc(d);
    setSavedMeta(m);
    setMeta(m);
  };
  /** Saves on the version read; when another device saved in between, asks «Ricarica» or «Tieni la mia». */
  const writeSession = async (input: SessionInput, base: SessionMeta): Promise<boolean> => {
    const stored = async () => (await core.listSessions([item.event.id]))[0];
    const r = await saveOrAsk(() => core.saveSession(item.event.id, input, version.current), {
      ask: askConflict,
      message: it.conflicts.session,
      keep: async () => core.saveSession(item.event.id, input, (await stored())?.version ?? null),
      reload: async () => applyStored(await stored(), base),
    });
    if (r.kind === "reloaded") return false;
    version.current = r.value.version ?? null;
    return true;
  };
  // Back on the page (another app, another tab): what another device saved is read again, unless «Modifica» holds
  // changes not saved yet (those meet the other version at «Salva»).
  useReloadOnReturn(async () => {
    const [stored] = await core.listSessions([item.event.id]);
    if ((stored?.version ?? null) !== version.current) applyStored(stored, savedMeta);
  }, dirty);
  /** Writes a document at once on top of what is stored (teams of the day, after the session). */
  const persistDoc = async (next: SessionDoc) => {
    const ok = await writeSession(
      {
        md: savedMeta.md as SessionInput["md"],
        plannedRpe: savedMeta.plannedRpe,
        focus: savedMeta.focus || null,
        doc: next as unknown as SessionInput["doc"],
      },
      savedMeta,
    );
    if (!ok) return;
    setSaved(next);
    setEverSaved(true);
  };
  /** «Salva» of «Modifica»: day, title and length on the event, the rest on the session. */
  const commit = async () => {
    setError("");
    try {
      const startsAt =
        meta.day !== savedMeta.day && week
          ? localIso(addDays(week.monday, meta.day), localParts(item.event.startsAt).time)
          : item.event.startsAt;
      if (meta.title !== savedMeta.title || meta.minutes !== savedMeta.minutes || startsAt !== item.event.startsAt)
        await core.updateEvent(item.event.id, {
          kind: item.event.kind,
          startsAt,
          durationMin: meta.minutes,
          title: meta.title.trim() || null,
          location: item.event.location,
          match: item.event.match,
        });
      const ok = await writeSession(
        {
          md: meta.md as SessionInput["md"],
          plannedRpe: meta.plannedRpe,
          focus: meta.focus.trim() || null,
          doc: doc as unknown as SessionInput["doc"],
        },
        { ...meta, day: meta.day },
      );
      if (!ok) {
        // The stored session is on the page again; day, title and length were saved on the event above.
        setTab("sheet");
        onChange();
        return;
      }
      setSaved(doc);
      setSavedMeta(meta);
      setEverSaved(true);
      setSavedAt(new Date());
      setTab("sheet");
      onChange();
    } catch (err) {
      setError((err as Error).message);
    }
  };
  /** «Annulla» of «Modifica»: back to what is stored; a new session never saved goes away (TrainMind's draft). */
  const cancel = async () => {
    if (!everSaved) {
      try {
        await core.deleteEvent(item.event.id);
      } catch {
        // Already gone.
      }
      onClose();
      onChange();
      return;
    }
    setDoc(saved);
    setMeta(savedMeta);
    setTab("sheet");
  };
  /** Closing with unsaved changes asks first. */
  const close = async () => {
    if (dirty && !(await askConfirm(s.unsaved, { action: s.discard, danger: true }))) return;
    if (!everSaved) return void cancel();
    onClose();
  };
  /** «Salva» of «Dopo la seduta»: state, exercises, notes; held → its new exercises go in the library. */
  const saveAfter = async () => {
    setError("");
    try {
      const next: SessionOutcome = {
        items: after.items,
        ...(after.status === "done" ? { status: "done" as const } : {}),
      };
      await core.saveSessionOutcome(item.event.id, next);
      let added = 0;
      let groups = saved.groups;
      if (next.status === "done") {
        const category = savedMeta.md ? (MD_INFO[savedMeta.md as keyof typeof MD_INFO]?.type ?? null) : null;
        groups = [];
        for (const g of saved.groups) {
          const items: Exercise[] = [];
          for (const e of g.items) {
            const key = `${g.id}:${e.id}`;
            if (!e.drillId && toLibrary.has(key) && next.items[key]?.done !== false) {
              // One with the same name already in the club's library: this session counts as one more use of it.
              const same = sameNameDrill(drills, e.name);
              if (same) items.push({ ...e, drillId: same.id, drillVersion: same.version });
              else {
                const d = await core.saveDrill(team.orgId, toDrillInput(e, category));
                items.push({ ...e, drillId: d.id, drillVersion: d.version });
                added++;
              }
            } else items.push(e);
          }
          groups.push({ ...g, items });
        }
      }
      const nextDoc = sessionDocOf(groups, afterNotes, saved.teams);
      await persistDoc(nextDoc);
      // The copy of «Modifica» takes the library ids and the notes, keeping its own changes.
      const ids = new Map(groups.flatMap((g) => g.items.map((e) => [`${g.id}:${e.id}`, e] as const)));
      setDoc((d) =>
        sessionDocOf(
          d.groups.map((g) => ({
            ...g,
            items: g.items.map((e) => {
              const stored = ids.get(`${g.id}:${e.id}`);
              return stored?.drillId && !e.drillId
                ? { ...e, drillId: stored.drillId, drillVersion: stored.drillVersion! }
                : e;
            }),
          })),
          afterNotes,
          d.teams,
        ),
      );
      setOutcome(next);
      setAfter(next);
      setToLibrary(libraryKeys(nextDoc));
      setSavedAt(new Date());
      if (next.status === "done") toast(s.savedHeld(added), "ok");
      if (added) void loadDrills();
      onChange();
    } catch (err) {
      setError((err as Error).message);
    }
  };
  /** The teams of the day are saved at once (TrainMind saves them outside «Salva»). */
  const saveTeams = async (teams: SessionTeam[] | undefined) => {
    setError("");
    try {
      await persistDoc(sessionDocOf(saved.groups, saved.notes, teams));
      setDoc((d) => sessionDocOf(d.groups, d.notes, teams));
      onChange();
    } catch (err) {
      setError((err as Error).message);
    }
  };
  const aiOn = useAi();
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

  const header = (
    <>
      {!page && (
        <div className="row between">
          <h2>
            {savedMeta.md && (
              <Chip kind={(MD_INFO[savedMeta.md as keyof typeof MD_INFO]?.kind as DayKind | undefined) ?? null}>
                {savedMeta.md}
              </Chip>
            )}{" "}
            {savedMeta.title || t.session}
            {outcome.status === "done" && <span className="badge">{s.held}</span>}
          </h2>
          {/* Always in the corner of the sticky header, on a phone too (22/11: «non ho modo di chiudere»). */}
          <button className="sheet-close" onClick={() => void close()} aria-label={t.close} title={`${t.close} (Esc)`}>
            ✕
          </button>
        </div>
      )}
      <div className="row sheet-actions">
        {/* E4: one main action (to the pitch; in «Modifica» and «Dopo» it is their «Salva»), the others in a neutral
            row, «Duplica su…» in the menu. */}
        <ButtonLink variant={tab === "sheet" ? "primary" : "secondary"} href={`#/settimana/campo/${item.event.id}`}>
          {it.modules.train.field.open}
        </ButtonLink>
        {!page && <ButtonLink href={`#/settimana/seduta/${item.event.id}`}>{s.openPage}</ButtonLink>}
        {canPlanAll && (
          <ShareButton
            kind="session"
            targetId={item.event.id}
            label={it.modules.train.share.shareSession}
            options={[
              { value: "", label: it.modules.train.share.allGroups },
              ...saved.groups.map((g) => ({ value: g.id, label: g.name })),
            ]}
          />
        )}
        <ButtonLink href={`#/settimana/stampa/${item.event.id}`}>{s.print}</ButtonLink>
        {canPlanAll && week && freeDays(week, item.day, true).length > 0 && (
          <Menu
            items={freeDays(week, item.day, true).map((d) => ({
              label: s.duplicateOn(t.days[d] ?? "", week.md[d] ?? ""),
              onSelect: () =>
                void duplicateSession(team, item, week, d as Weekday).then(
                  () => {
                    toast(s.duplicated(t.days[d] ?? ""), "ok");
                    onChange();
                  },
                  (err: Error) => setError(err.message),
                ),
            }))}
          />
        )}
        {savedAt && <SaveIndicator state={{ kind: "saved", at: savedAt }} />}
      </div>
      <Tabs
        label={t.session}
        value={tab}
        onChange={setTab}
        tabs={[
          { value: "sheet", label: s.tabSheet },
          ...(canEdit ? [{ value: "edit" as const, label: dirty ? `${s.tabEdit} •` : s.tabEdit }] : []),
          { value: "after", label: s.tabAfter },
        ]}
      />
      {notice && <p className="notice">{notice}</p>}
    </>
  );

  const groupTabs = (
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
      {tab === "edit" && canPlanAll && (
        <div className="row tight">
          <button onClick={() => void propose()}>{s.proposeGroups}</button>
          {doc.groups.length <= MAX_EXTRA_GROUPS && (
            <Select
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
            </Select>
          )}
        </div>
      )}
    </div>
  );

  // The teams of the day (TrainMind's «Squadre della seduta», in the sheet): saved at once.
  const teamsBlock = (
    <Section title={s.teams} label={s.teams} intro={s.teamsHint(mainPlayers.length)}>
      {canPlanAll && (
        <div className="row">
          <label className="field small">
            <span>{s.groups}</span>
            <Select value={groups} onChange={(e) => setGroups(Number(e.target.value))}>
              {[2, 3, 4].map((n) => (
                <option key={n} value={n}>
                  {n}
                </option>
              ))}
            </Select>
          </label>
          <button
            disabled={mainPlayers.length < 2}
            onClick={() =>
              void saveTeams(sessionTeams(mainPlayers, groups, mainOf(saved).items, Date.now() % 100000, systemsOf))
            }
          >
            {saved.teams ? s.reshuffle : s.propose}
          </button>
          {saved.teams && (
            <button className="ghost" onClick={() => void saveTeams(undefined)}>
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
              void saveTeams(startersTeams(mainPlayers, eve.lineup, eve.opponentSystem, Date.now() % 100000))
            }
          >
            {s.startersVsReserves}
          </button>
          {!eve.lineup && <span className="muted small">{s.startersNeedLineup}</span>}
        </div>
      )}
      {saved.teams && (
        <TeamsPanel
          teams={saved.teams}
          players={players}
          systems={teamsSystems(mainOf(saved).items, systemsOf)}
          {...(startersLabels ? { labels: [s.starters, s.reserves] } : {})}
          {...(canPlanAll ? { onChange: (teams: SessionTeam[]) => void saveTeams(teams) } : {})}
        />
      )}
    </Section>
  );

  const sheet = (
    <>
      <div className="row tight">
        <span className="badge">{t.minutes(savedMeta.minutes)}</span>
        {savedMeta.plannedRpe !== null && <span className="badge">RPE {savedMeta.plannedRpe}</span>}
        <span className="muted">
          {t.realRpe}: {realRpe ?? "—"} · {t.present(item.present)}
        </span>
      </div>
      {savedMeta.focus && <p>{savedMeta.focus}</p>}
      {limited.length > 0 && (
        <p className="notice">
          <b>{s.limited}:</b>{" "}
          {limited.map((l) => `${playerName(players.find((p) => p.id === l.id)!)} (${l.why})`).join(", ")}
        </p>
      )}
      {teamsBlock}
      {saved.groups.length > 1 && groupTabs}
      <Section title={t.exercises} label={t.exercises}>
        {!savedItems.length && <p className="muted">{s.empty}</p>}
        <ol className="exercise-list sheet-exercises">
          {savedItems.map((e, k) => (
            <li key={e.id ?? k} className="exercise-row tu-wrap">
              <span className="grow">
                <span className="muted">{t.phases[String(e.phase) as keyof typeof t.phases] ?? e.phase}</span>{" "}
                <b>{e.name}</b> <span className="muted">{t.minutes(e.minutes)}</span>
                {(() => {
                  const c = spaceCheck(e, savedMeta.md, spaces);
                  return c ? (
                    <span
                      className={`badge${c.verdict === "ok" ? "" : " warn"}`}
                      title={s.spaceRange(c.range[0], c.range[1])}
                    >
                      {s.spacePerPlayer(c.perPlayer, c.verdict)}
                    </span>
                  ) : null;
                })()}
                {e.id && timed.has(`${gid}:${e.id}`) && (
                  <span className="badge">{s.realTime(Math.round(timed.get(`${gid}:${e.id}`)! / 60))}</span>
                )}
              </span>
              {(e.teams || isTeamGame(e)) && teamsMode(e) !== "none" && (
                <span className="small sheet-teams">
                  <span className="muted">{s.teamsMode}:</span>{" "}
                  {saved.teams?.length ? teamsLine(teamsMode(e), saved.teams.length) : s.teamsNeeded}
                </span>
              )}
              <ExerciseDetails exercise={e} onFullscreen={() => setFull(k)} />
            </li>
          ))}
        </ol>
      </Section>
      {full !== null && savedItems[full] && (
        <ExerciseFullscreen exercises={savedItems} start={full} onClose={() => setFull(null)} />
      )}
      {saved.notes && (
        <p>
          <b>{s.notes}:</b> {saved.notes}
        </p>
      )}
    </>
  );

  const edit = (
    <>
      <div className="row">
        {week && (
          <label className="field small">
            <span>{s.day}</span>
            <Select
              value={meta.day}
              disabled={!canPlanAll}
              onChange={(e) => {
                const day = Number(e.target.value) as Weekday;
                const md = week.md[day];
                setMeta((m) => ({ ...m, day, md: md && md !== "MD" ? md : m.md }));
              }}
            >
              {[item.day, ...freeDays(week, item.day, false)]
                .sort((a, b) => a - b)
                .map((d) => (
                  <option key={d} value={d}>
                    {t.daysLong[d]} {week.md[d] ?? ""}
                  </option>
                ))}
            </Select>
          </label>
        )}
        <label className="field small">
          <span>{s.type}</span>
          <Select
            value={meta.md ?? ""}
            disabled={!canPlanAll}
            onChange={(e) => setMeta((m) => ({ ...m, md: e.target.value || null }))}
          >
            <option value="">—</option>
            {MD_TYPES.map((md) => (
              <option key={md} value={md}>
                {md} · {MD_INFO[md].type}
              </option>
            ))}
          </Select>
        </label>
        <label className="field small">
          <span>{s.length}</span>
          <input
            type="number"
            min={10}
            max={240}
            value={meta.minutes}
            disabled={!canPlanAll}
            onChange={(e) => setMeta((m) => ({ ...m, minutes: Number(e.target.value) || m.minutes }))}
          />
        </label>
        <label className="field small">
          <span>{t.plannedRpe}</span>
          <Select
            value={meta.plannedRpe ?? ""}
            disabled={!canPlanRpe}
            onChange={(e) => setMeta((m) => ({ ...m, plannedRpe: e.target.value ? Number(e.target.value) : null }))}
          >
            <option value="">—</option>
            {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((n) => (
              <option key={n} value={n}>
                {n}
              </option>
            ))}
          </Select>
        </label>
      </div>
      <label className="field">
        <span>{s.title}</span>
        <input
          value={meta.title}
          maxLength={200}
          disabled={!canPlanAll}
          onChange={(e) => setMeta((m) => ({ ...m, title: e.target.value }))}
        />
      </label>
      <label className="field">
        <span>{t.focus}</span>
        <input value={focus} maxLength={500} disabled={!canPlanAll} onChange={(e) => setFocus(e.target.value)} />
      </label>
      <p className={total > meta.minutes ? "warn-text" : "muted"}>{s.minutesOf(total, meta.minutes)}</p>
      {groupTabs}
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
      <Section title={t.exercises} label={t.exercises}>
        {!items.length && <p className="muted">{s.empty}</p>}
        <ExerciseList
          items={items}
          groupId={group.id}
          timed={timed}
          drills={drills}
          held={false}
          outcome={outcome}
          canRate={false}
          canEdit={canEditGroup}
          onRate={() => undefined}
          onMove={move}
          onEdit={(k) => setEditing(k)}
          onReplace={(k) => setReplacing(k)}
          onRemove={(k) => void save(withItems(items.filter((_, i) => i !== k)))}
        />
      </Section>
      {canEditGroup && (
        <div className="row">
          <button onClick={() => setPicking(true)}>+ {s.add}</button>
          {aiOn.train && (
            <AiButton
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
                    ai.sessionRequest(meta.md ?? "", meta.minutes, focus),
                  );
                  if (items.length && !(await askConfirm(ai.replaceItems, { action: it.ui.replace }))) return;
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
            </AiButton>
          )}
          {aiOn.train && items.length > 0 && (
            <button disabled={aiWork !== null} onClick={() => void runGroupAi("adapt")}>
              {aiWork === "adapt" ? ai.thinking : ai.adapt}
            </button>
          )}
        </div>
      )}
      {canEditGroup && aiOn.train && (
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
          <AiButton type="submit" disabled={aiWork !== null}>
            {aiWork === "new" ? ai.thinking : ai.newExercise}
          </AiButton>
        </form>
      )}
      <div className="row end edit-actions">
        {canPlanAll && everSaved && (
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
        )}
        <span className="grow" />
        <button onClick={() => void cancel()}>{s.cancel}</button>
        <button className="primary" disabled={!dirty && everSaved} onClick={() => void commit()}>
          {s.save}
        </button>
      </div>
    </>
  );

  const allItems = saved.groups.flatMap((g) =>
    g.items.map((e) => ({ e, key: `${g.id}:${e.id}`, group: saved.groups.length > 1 ? g.name : "" })),
  );
  const afterTab = (
    <>
      <label className="field small">
        <span>{s.state}</span>
        <Select
          value={after.status ?? ""}
          disabled={!canRate}
          onChange={(e) =>
            setAfter((a) => {
              const { status: _s, ...rest } = a;
              return e.target.value === "done" ? { ...rest, status: "done" } : rest;
            })
          }
        >
          <option value="">{s.toDo}</option>
          <option value="done">{s.held}</option>
        </Select>
      </label>
      {/* Attendance and RPE (TrainMind's «Presenze e RPE»): saved with its own button, as the calendar. */}
      <h3>
        {it.calendar.attendanceRpe} · {t.present(item.present)}
      </h3>
      {outToday && (
        <AttendancePanel event={item.event} players={players} onSaved={onChange} embedded unavailable={outToday} />
      )}
      <h3>{s.doneExercises}</h3>
      <p className="muted small">{s.doneExercisesHint}</p>
      <ul className="after-exercises">
        {allItems.map(({ e, key, group: g }) => {
          const o = after.items[key] ?? {};
          return (
            <li key={key} className="row tight">
              <span className="grow">
                {g && <span className="muted">{g} · </span>}
                <b>{e.name}</b> <span className="muted">{t.minutes(e.minutes)}</span>
              </span>
              <label className="row tight small">
                <input
                  type="checkbox"
                  checked={o.done !== false}
                  disabled={!canRate || !e.id}
                  aria-label={`${s.done} · ${e.name}`}
                  onChange={(x) => rate(key, { ...o, done: x.target.checked })}
                />
                {s.done}
              </label>
              <Select
                value={o.rating ?? ""}
                disabled={!canRate || !e.id}
                aria-label={`${s.rating} · ${e.name}`}
                onChange={(x) => {
                  const { rating: _r, ...rest } = o;
                  rate(key, x.target.value ? { ...rest, rating: x.target.value as "good" | "review" } : rest);
                }}
              >
                <option value="">{s.rating}</option>
                <option value="good">{s.ratings.good}</option>
                <option value="review">{s.ratings.review}</option>
              </Select>
              {e.drillId ? (
                <span className="muted small">{s.inLibrary}</span>
              ) : (
                <label className="row tight small">
                  <input
                    type="checkbox"
                    checked={toLibrary.has(key)}
                    disabled={!canRate || !e.id}
                    aria-label={`${s.saveLibrary} · ${e.name}`}
                    onChange={(x) =>
                      setToLibrary((set) => {
                        const n = new Set(set);
                        if (x.target.checked) n.add(key);
                        else n.delete(key);
                        return n;
                      })
                    }
                  />
                  {s.saveLibrary}
                </label>
              )}
            </li>
          );
        })}
      </ul>
      <label className="field">
        <span>{s.afterNotes}</span>
        <textarea
          rows={2}
          disabled={!canPlanAll}
          value={afterNotes}
          placeholder={s.afterNotesHint}
          onChange={(e) => setAfterNotes(e.target.value)}
        />
      </label>
      {canRate && (
        <div className="row end">
          <button
            onClick={() => {
              setAfter(outcome);
              setAfterNotes(saved.notes ?? "");
              setToLibrary(libraryKeys(saved));
            }}
          >
            {s.cancel}
          </button>
          <button className="primary" onClick={() => void saveAfter()}>
            {s.save}
          </button>
        </div>
      )}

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
                  <Select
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
                  </Select>
                )}
              </li>
            );
          })}
      </ul>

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
            <Select value={guestPos} onChange={(e) => setGuestPos(e.target.value)}>
              <option value="">—</option>
              {ALL_POSITIONS.map((x) => (
                <option key={x} value={x}>
                  {x}
                </option>
              ))}
            </Select>
          </label>
          <button type="submit" disabled={!guestName.trim()}>
            + {s.addGuest}
          </button>
        </form>
      )}
    </>
  );

  return (
    <section className={page ? "stack session-page" : "panel stack"} aria-label={t.session}>
      {header}
      {tab === "sheet" && sheet}
      {tab === "sheet" && (
        <SessionClips
          eventId={item.event.id}
          team={team}
          groups={doc.groups.map((g) => ({ id: g.id, name: g.name }))}
          canEdit={canEdit}
        />
      )}
      {tab === "edit" && canEdit && edit}
      {tab === "after" && afterTab}
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      {replacing !== null && items[replacing] && (
        <LibraryDialog
          drills={drills}
          suggest={suggest}
          onClose={() => setReplacing(null)}
          onPick={(e) => {
            const old = items[replacing]!;
            setReplacing(null);
            // TrainMind's «Sostituisci… dalla libreria»: same minutes and phase, same place in the session.
            void save(
              withItems(
                items.map((x, i) =>
                  i === replacing
                    ? { ...e, minutes: old.minutes, phase: old.phase, ...(old.id ? { id: old.id } : {}) }
                    : x,
                ),
              ),
            );
          }}
        />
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
          {...(canEditGroup && aiOn.train ? { aiTools } : {})}
        />
      )}
      {confirmDialog}
      {conflictDialog}
    </section>
  );
}

// The match plan opens the drawing dialog from here (lazy import in squad/MatchPlan.tsx).
export { DrawDialog } from "./session/DrawDialog";
