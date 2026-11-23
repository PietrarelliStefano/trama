/**
 * Trama Squad base (docs/SQUAD_BASE.md): the team's matches; for each one the call-up with the response,
 * the line-up (proposed by `proposeFormation`), the result with minutes, goals and cards, and the
 * suspensions due from the cards (`suspensionsDue`), registered as availability. Shown with a squad right.
 */
import type {
  SessionGuest,
  Attendance,
  Availability,
  CalendarEvent,
  Callup,
  CallupResponse,
  LineupDoc,
  MatchPlayer,
  Player,
  Team,
} from "@trama/core-data";
import { playerName, recentlyBack, unavailableOn } from "@trama/core-data";
import {
  ALL_POSITIONS,
  conditionFactor,
  lineupPlayer,
  proposeFormation,
  slotsOf,
  suspensionsDue,
  type PlayerCondition,
} from "@trama/lineup";
import { addDays, mondayOf, type MatchReview } from "@trama/method";
import { useCallback, useEffect, useState } from "react";
import { it } from "../../it";
import { useEntitlement } from "../../rights";
import { core } from "../../store";
import { SuiteNav } from "../../SuiteNav";
import { MatchPlanTab } from "./MatchPlan";
import { Standings } from "./Standings";
import { matchReport } from "./report";
import { loadReadiness } from "../train/readiness";
import { dayLabel, localParts, today } from "../../team/dates";
import { useTeam } from "../../team/team";

const t = it.modules.squad;
const SYSTEMS = ["1-4-3-3", "1-4-4-2", "1-4-2-3-1", "1-3-5-2", "1-3-4-3", "1-4-3-1-2", "1-5-3-2"];
type Tab = "callup" | "lineup" | "result" | "plan";

interface MatchData {
  players: Player[];
  callups: Callup[];
  lineup: LineupDoc | null;
  figures: MatchPlayer[];
  attendance: Attendance[];
  availability: Availability[];
  /** Trainings of the week before the match: present / total per player. */
  trainings: Map<string, [number, number]>;
  /** The match plan has something written or drawn. */
  planReady: boolean;
  /** Extra players of this match only (lent by another team): called up by definition, never in the roster. */
  guests: Player[];
  /** How each player arrives at the match (readiness, trainings, limits), for the proposed line-up. */
  condition: Map<string, PlayerCondition>;
}

/** A guest of the match as a player of the line-up and of the plan (same shape as in Train's session). */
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

async function loadMatch(team: Team, e: CalendarEvent): Promise<MatchData> {
  const day = localParts(e.startsAt).date;
  const players = await core.listPlayers(team.id);
  const [callups, lineup, figures, attendance, availability, week, plan, guests] = await Promise.all([
    core.listCallups([e.id]),
    core.getLineup(e.id),
    core.listMatchPlayers([e.id]),
    core.listAttendance(e.id),
    core.listAvailability(players.map((p) => p.id)),
    core.listEvents(team.id, `${addDays(day, -7)}T00:00:00Z`, e.startsAt),
    core.getMatchPlan(e.id).catch(() => null),
    core.listGuests([e.id]).catch(() => []),
  ]);
  const planReady = !!plan && (plan.concepts.some((c) => c.text.trim()) || plan.diagrams.length > 0);
  const trainings = new Map<string, [number, number]>();
  const done = week.filter((x) => x.kind === "training");
  const att = await Promise.all(done.map((x) => core.listAttendance(x.id)));
  for (const p of players) {
    const counted = att.filter((rows) => rows.length);
    const present = counted.filter((rows) =>
      rows.some((a) => a.playerId === p.id && (a.status === "present" || a.status === "late")),
    );
    trainings.set(p.id, [present.length, counted.length]);
  }
  // Readiness of the match day (Train, when the team has it) and who trains with a limit.
  const readiness = await loadReadiness(team, day).catch(() => []);
  const back = recentlyBack(availability, day);
  const doubtful = new Set(
    availability
      .filter((r) => r.status === "doubtful" && r.fromDate <= day && (!r.toDate || r.toDate >= day))
      .map((r) => r.playerId),
  );
  const condition = new Map<string, PlayerCondition>(
    players.map((p) => [
      p.id,
      {
        readiness: readiness.find((r) => r.player.id === p.id)?.readiness.color ?? null,
        trained: trainings.get(p.id) ?? [0, 0],
        limited: doubtful.has(p.id) || back.has(p.id),
      },
    ]),
  );
  return {
    condition,
    players,
    callups,
    lineup,
    figures,
    attendance,
    availability,
    trainings,
    planReady,
    guests: guests.map((g) => guestPlayer(g, team.id)),
  };
}

function Callups({
  match,
  data,
  canEdit,
  onSaved,
}: {
  match: CalendarEvent;
  data: MatchData;
  canEdit: boolean;
  onSaved: () => void;
}) {
  const day = localParts(match.startsAt).date;
  const out = unavailableOn(data.availability, day);
  const [rows, setRows] = useState(
    () => new Map(data.callups.map((c) => [c.playerId, { response: c.response, note: c.note ?? "" }])),
  );
  const [msg, setMsg] = useState("");
  const [error, setError] = useState("");
  const set = (id: string, v: { response: CallupResponse; note: string } | null) => {
    const next = new Map(rows);
    if (v) next.set(id, v);
    else next.delete(id);
    setRows(next);
  };
  const counts = [...rows.values()].reduce(
    (a, r) => ({ ...a, [r.response]: (a[r.response] ?? 0) + 1 }),
    {} as Record<string, number>,
  );
  return (
    <div className="stack">
      <p className="muted">{t.callupSummary(rows.size, counts.yes ?? 0, counts.no ?? 0, counts.pending ?? 0)}</p>
      {canEdit && (
        <div className="row">
          <button
            onClick={() => {
              const next = new Map(rows);
              for (const p of data.players)
                // «Acciaccato» can be called up (TrainMind: available, limited).
                if ((out.get(p.id) ?? "doubtful") === "doubtful" && !next.has(p.id))
                  next.set(p.id, { response: "pending", note: "" });
              setRows(next);
            }}
          >
            {t.callAvailable}
          </button>
        </div>
      )}
      <table className="list">
        <thead>
          <tr>
            <th>{t.called}</th>
            <th>{t.player}</th>
            <th>{t.trainings}</th>
            <th>{t.response}</th>
            <th>{t.note}</th>
          </tr>
        </thead>
        <tbody>
          {data.players.map((p) => {
            const r = rows.get(p.id);
            const status = out.get(p.id);
            const [present, total] = data.trainings.get(p.id) ?? [0, 0];
            return (
              <tr key={p.id} className={status ? "unavailable" : ""}>
                <td>
                  <input
                    type="checkbox"
                    aria-label={t.callPlayer(playerName(p))}
                    disabled={!canEdit}
                    checked={!!r}
                    onChange={(e) => set(p.id, e.target.checked ? { response: "pending", note: "" } : null)}
                  />
                </td>
                <td>
                  {p.number !== null && <span className="muted">{p.number} </span>}
                  {playerName(p)}
                  {status && <span className="warn-text small"> · {t.unavailable[status]}</span>}
                </td>
                <td className="muted">{total ? `${present}/${total}` : "—"}</td>
                <td>
                  {r && (
                    <select
                      aria-label={t.responseOf(playerName(p))}
                      disabled={!canEdit}
                      value={r.response}
                      onChange={(e) => set(p.id, { ...r, response: e.target.value as CallupResponse })}
                    >
                      {(["pending", "yes", "maybe", "no"] as const).map((x) => (
                        <option key={x} value={x}>
                          {t.responses[x]}
                        </option>
                      ))}
                    </select>
                  )}
                </td>
                <td>
                  {r && (
                    <input
                      aria-label={t.noteOf(playerName(p))}
                      disabled={!canEdit}
                      maxLength={200}
                      value={r.note}
                      onChange={(e) => set(p.id, { ...r, note: e.target.value })}
                    />
                  )}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
      <MatchGuests match={match} guests={data.guests} canEdit={canEdit} onChange={onSaved} />
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      {msg && <p className="muted">{msg}</p>}
      {canEdit && (
        <div className="row end">
          <button
            className="primary"
            onClick={async () => {
              setError("");
              try {
                await core.setCallups(
                  match.id,
                  [...rows].map(([playerId, r]) => ({ playerId, response: r.response, note: r.note })),
                );
                setMsg(t.saved);
                onSaved();
              } catch (e) {
                setError((e as Error).message);
              }
            }}
          >
            {t.saveCallup}
          </button>
        </div>
      )}
    </div>
  );
}

/** Why a player is not at their best, in a few words (empty when fit). */
function conditionNote(c: PlayerCondition | undefined): string {
  if (!c) return "";
  return conditionFactor(c)
    .reasons.map((r) =>
      r.kind === "readiness"
        ? t.condition[r.color]
        : r.kind === "limited"
          ? t.condition.limited
          : t.condition.trained(r.present, r.total),
    )
    .join(" · ");
}

function Lineup({
  match,
  data,
  canEdit,
  onSaved,
}: {
  match: CalendarEvent;
  data: MatchData;
  canEdit: boolean;
  onSaved: () => void;
}) {
  const called = data.callups.filter((c) => c.response !== "no").map((c) => c.playerId);
  const pool = [...data.players.filter((p) => called.includes(p.id)), ...data.guests];
  const [doc, setDoc] = useState<LineupDoc>(
    () => data.lineup ?? { schema: "lineup/1", system: "1-4-3-3", slots: slotsOf("1-4-3-3").map(() => ""), bench: [] },
  );
  const [msg, setMsg] = useState("");
  const [error, setError] = useState("");
  const slots = slotsOf(doc.system);
  const inSlots = new Set(doc.slots.filter(Boolean));
  const bench = pool.filter((p) => !inSlots.has(p.id)).map((p) => p.id);
  const name = (id: string) => {
    const p = data.players.find((x) => x.id === id) ?? data.guests.find((x) => x.id === id);
    return p ? `${p.number !== null ? `${p.number} ` : ""}${playerName(p)}` : "—";
  };
  if (!pool.length) return <p className="muted">{t.noCalled}</p>;
  return (
    <div className="stack">
      <div className="row">
        <label className="field small">
          <span>{t.system}</span>
          <select
            disabled={!canEdit}
            value={doc.system}
            onChange={(e) => setDoc({ ...doc, system: e.target.value, slots: slotsOf(e.target.value).map(() => "") })}
          >
            {SYSTEMS.map((x) => (
              <option key={x} value={x}>
                {x}
              </option>
            ))}
          </select>
        </label>
        {canEdit && (
          <button
            onClick={() =>
              setDoc({
                ...doc,
                slots: proposeFormation(
                  doc.system,
                  pool.map((p) => lineupPlayer(p)),
                  // Who arrives tired, unready or after few trainings weighs less for a place.
                  new Map(pool.map((p) => [p.id, conditionFactor(data.condition.get(p.id) ?? {}).factor])),
                ),
              })
            }
          >
            {t.propose}
          </button>
        )}
        <a className="button" href={`#/partite/stampa/${match.id}`}>
          {t.print}
        </a>
      </div>
      <div className="lineup-grid">
        {slots.map((slot, k) => (
          <label key={k} className="field small">
            <span>{t.slots[slot as keyof typeof t.slots] ?? slot}</span>
            <select
              disabled={!canEdit}
              value={doc.slots[k] ?? ""}
              onChange={(e) => {
                const next = [...doc.slots];
                while (next.length < slots.length) next.push("");
                // A player is in one place only.
                for (let i = 0; i < next.length; i++) if (next[i] === e.target.value) next[i] = "";
                next[k] = e.target.value;
                setDoc({ ...doc, slots: next });
              }}
            >
              <option value="">—</option>
              {pool.map((p) => (
                <option key={p.id} value={p.id}>
                  {name(p.id)}
                </option>
              ))}
            </select>
            {doc.slots[k] && conditionNote(data.condition.get(doc.slots[k]!)) && (
              <small className="warn-text">{conditionNote(data.condition.get(doc.slots[k]!))}</small>
            )}
          </label>
        ))}
      </div>
      <p>
        <b>{t.bench}:</b> {bench.map(name).join(", ") || "—"}
      </p>
      <label className="field small">
        <span>{t.captain}</span>
        <select
          disabled={!canEdit}
          value={doc.captain ?? ""}
          onChange={(e) =>
            setDoc({ ...doc, ...(e.target.value ? { captain: e.target.value } : { captain: undefined }) } as LineupDoc)
          }
        >
          <option value="">—</option>
          {doc.slots.filter(Boolean).map((id) => (
            <option key={id} value={id}>
              {name(id)}
            </option>
          ))}
        </select>
      </label>
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      {msg && <p className="muted">{msg}</p>}
      {canEdit && (
        <div className="row end">
          <button
            className="primary"
            onClick={async () => {
              setError("");
              try {
                const { captain, ...rest } = doc;
                await core.saveLineup(match.id, { ...rest, bench, ...(captain ? { captain } : {}) });
                setMsg(t.saved);
                onSaved();
              } catch (e) {
                setError((e as Error).message);
              }
            }}
          >
            {t.saveLineup}
          </button>
        </div>
      )}
    </div>
  );
}

function Result({
  match,
  data,
  canEdit,
  onSaved,
}: {
  match: CalendarEvent;
  data: MatchData;
  canEdit: boolean;
  onSaved: () => void;
}) {
  const called = data.callups.map((c) => c.playerId);
  const list = data.players.filter(
    (p) => called.includes(p.id) || data.attendance.some((a) => a.playerId === p.id && a.minutes),
  );
  const [gf, setGf] = useState(match.match?.goalsFor?.toString() ?? "");
  const [ga, setGa] = useState(match.match?.goalsAgainst?.toString() ?? "");
  const [rows, setRows] = useState(
    () =>
      new Map(
        list.map((p) => {
          const f = data.figures.find((x) => x.playerId === p.id);
          const a = data.attendance.find((x) => x.playerId === p.id);
          return [
            p.id,
            {
              minutes: a?.minutes?.toString() ?? "",
              goals: f?.goals ?? 0,
              assists: f?.assists ?? 0,
              yellow: f?.yellow ?? 0,
              red: f?.red ?? false,
            },
          ];
        }),
      ),
  );
  const [msg, setMsg] = useState("");
  const [error, setError] = useState("");
  const set = (
    id: string,
    patch: Partial<{ minutes: string; goals: number; assists: number; yellow: number; red: boolean }>,
  ) => setRows(new Map(rows).set(id, { ...rows.get(id)!, ...patch }));
  if (!list.length) return <p className="muted">{t.noCalled}</p>;
  const num = (v: string) => (v.trim() === "" ? null : Math.max(0, Math.min(600, Number(v.replace(/\D/g, "")) || 0)));
  return (
    <div className="stack">
      <div className="row">
        <label className="field small">
          <span>{t.goalsFor}</span>
          <input
            inputMode="numeric"
            disabled={!canEdit}
            value={gf}
            onChange={(e) => setGf(e.target.value.replace(/\D/g, ""))}
          />
        </label>
        <label className="field small">
          <span>{t.goalsAgainst}</span>
          <input
            inputMode="numeric"
            disabled={!canEdit}
            value={ga}
            onChange={(e) => setGa(e.target.value.replace(/\D/g, ""))}
          />
        </label>
      </div>
      <table className="list">
        <thead>
          <tr>
            <th>{t.player}</th>
            <th>{t.minutes}</th>
            <th>{t.goals}</th>
            <th>{t.assists}</th>
            <th>{t.yellow}</th>
            <th>{t.red}</th>
          </tr>
        </thead>
        <tbody>
          {list.map((p) => {
            const r = rows.get(p.id)!;
            const n = playerName(p);
            const small = (label: string, v: number, key: "goals" | "assists") => (
              <input
                aria-label={label}
                className="tiny"
                inputMode="numeric"
                disabled={!canEdit}
                value={v || ""}
                onChange={(e) => set(p.id, { [key]: Math.min(20, Number(e.target.value.replace(/\D/g, "")) || 0) })}
              />
            );
            return (
              <tr key={p.id}>
                <td>{n}</td>
                <td>
                  <input
                    aria-label={t.minutesOf(n)}
                    className="tiny"
                    inputMode="numeric"
                    disabled={!canEdit}
                    value={r.minutes}
                    onChange={(e) => set(p.id, { minutes: e.target.value.replace(/\D/g, "") })}
                  />
                </td>
                <td>{small(t.goalsOf(n), r.goals, "goals")}</td>
                <td>{small(t.assistsOf(n), r.assists, "assists")}</td>
                <td>
                  <select
                    aria-label={t.yellowOf(n)}
                    disabled={!canEdit}
                    value={r.yellow}
                    onChange={(e) => set(p.id, { yellow: Number(e.target.value) })}
                  >
                    {[0, 1, 2].map((x) => (
                      <option key={x} value={x}>
                        {x}
                      </option>
                    ))}
                  </select>
                </td>
                <td>
                  <input
                    type="checkbox"
                    aria-label={t.redOf(n)}
                    disabled={!canEdit}
                    checked={r.red}
                    onChange={(e) => set(p.id, { red: e.target.checked })}
                  />
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      {msg && <p className="muted">{msg}</p>}
      {canEdit && (
        <div className="row end">
          <button
            className="primary"
            onClick={async () => {
              setError("");
              try {
                const info = { ...(match.match ?? {}) };
                if (gf !== "" && ga !== "") Object.assign(info, { goalsFor: Number(gf), goalsAgainst: Number(ga) });
                await core.updateEvent(match.id, {
                  kind: match.kind,
                  startsAt: match.startsAt,
                  durationMin: match.durationMin,
                  title: match.title,
                  location: match.location,
                  match: info,
                });
                // Minutes on attendance (they enter Train's load); the RPE already given is kept.
                await core.setAttendance(
                  match.id,
                  list
                    .filter((p) => rows.get(p.id)!.minutes !== "" || data.attendance.some((a) => a.playerId === p.id))
                    .map((p) => {
                      const a = data.attendance.find((x) => x.playerId === p.id);
                      const minutes = num(rows.get(p.id)!.minutes);
                      return {
                        playerId: p.id,
                        status: minutes ? "present" : (a?.status ?? "absent"),
                        rpe: a?.rpe ?? null,
                        minutes,
                      };
                    }),
                );
                await core.setMatchPlayers(
                  match.id,
                  list.map((p) => {
                    const r = rows.get(p.id)!;
                    return { playerId: p.id, goals: r.goals, assists: r.assists, yellow: r.yellow, red: r.red };
                  }),
                );
                setMsg(t.saved);
                onSaved();
              } catch (e) {
                setError((e as Error).message);
              }
            }}
          >
            {t.saveResult}
          </button>
          <a className="button" href={`#/partite/report/${match.id}`}>
            {t.openReport}
          </a>
        </div>
      )}
      {!canEdit && (
        <a className="button" href={`#/partite/report/${match.id}`}>
          {t.openReport}
        </a>
      )}
    </div>
  );
}

function Suspensions({ team, canEdit, version }: { team: Team; canEdit: boolean; version: number }) {
  const [due, setDue] = useState<{ player: Player; s: ReturnType<typeof suspensionsDue>[number] }[] | null>(null);
  const [rule, setRule] = useState({ yellowLimit: 5, redMatches: 1 });
  const [error, setError] = useState("");
  const reload = useCallback(async () => {
    try {
      const [players, events, r] = await Promise.all([
        core.listPlayers(team.id),
        core.listEvents(team.id),
        core.getDisciplineRule(team.id),
      ]);
      setRule(r);
      const matches = events.filter((e) => e.kind === "match");
      const [figures, availability] = await Promise.all([
        core.listMatchPlayers(matches.map((m) => m.id)),
        core.listAvailability(players.map((p) => p.id)),
      ]);
      const dateOf = new Map(matches.map((m) => [m.id, localParts(m.startsAt).date]));
      const registered = availability
        .filter((a) => a.status === "suspended")
        .map((a) => ({ playerId: a.playerId, afterMatch: addDays(a.fromDate, -1) }));
      const list = suspensionsDue(
        figures.map((f) => ({ date: dateOf.get(f.eventId)!, playerId: f.playerId, yellow: f.yellow, red: f.red })),
        r,
        registered,
      );
      setDue(list.map((s) => ({ player: players.find((p) => p.id === s.playerId)!, s })).filter((x) => x.player));
    } catch (e) {
      setError((e as Error).message);
    }
  }, [team.id]);
  useEffect(() => {
    void reload();
  }, [reload, version]);
  return (
    <section className="panel stack" aria-label={t.suspensions}>
      <h2>{t.suspensions}</h2>
      <div className="row">
        <label className="field small">
          <span>{t.yellowLimit}</span>
          <input
            inputMode="numeric"
            disabled={!canEdit}
            value={rule.yellowLimit}
            onChange={(e) => setRule({ ...rule, yellowLimit: Number(e.target.value.replace(/\D/g, "")) || 0 })}
            onBlur={() =>
              canEdit && void core.saveDisciplineRule(team.id, rule).then(reload, (e: Error) => setError(e.message))
            }
          />
        </label>
        <label className="field small">
          <span>{t.redMatches}</span>
          <input
            inputMode="numeric"
            disabled={!canEdit}
            value={rule.redMatches}
            onChange={(e) => setRule({ ...rule, redMatches: Number(e.target.value.replace(/\D/g, "")) || 0 })}
            onBlur={() =>
              canEdit && void core.saveDisciplineRule(team.id, rule).then(reload, (e: Error) => setError(e.message))
            }
          />
        </label>
      </div>
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      {due && !due.length && <p className="muted">{t.noSuspensions}</p>}
      <ul className="readiness">
        {due?.map(({ player, s }) => (
          <li key={player.id + s.afterMatch} className="ready red">
            <span className="light" aria-hidden="true" />
            <span className="grow">
              <b>{playerName(player)}</b> · {s.reason === "red" ? t.dueRed(s.matches) : t.dueYellows(s.yellows)} ·{" "}
              <span className="muted">{t.after(dayLabel(`${s.afterMatch}T12:00:00`))}</span>
            </span>
            {canEdit && (
              <button
                onClick={async () => {
                  await core.addAvailability({
                    playerId: player.id,
                    status: "suspended",
                    fromDate: addDays(s.afterMatch, 1),
                    matches: s.matches,
                    note: s.reason === "red" ? t.noteRed : t.noteYellows(s.yellows),
                  });
                  await reload();
                }}
              >
                {t.register}
              </button>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}

function PrintLineup({ team, eventId }: { team: Team; eventId: string }) {
  const [state, setState] = useState<{ match: CalendarEvent; data: MatchData } | null>(null);
  useEffect(() => {
    void core.listEvents(team.id).then(async (events) => {
      const match = events.find((e) => e.id === eventId);
      if (match) setState({ match, data: await loadMatch(team, match) });
    });
  }, [team, eventId]);
  if (!state) return <p className="muted pad">{it.modules.loading}</p>;
  const { match, data } = state;
  const doc = data.lineup;
  const name = (id: string) => {
    const p = data.players.find((x) => x.id === id) ?? data.guests.find((x) => x.id === id);
    return p ? `${p.number ?? ""} ${playerName(p)}${doc?.captain === id ? ` (${t.captainShort})` : ""}` : "—";
  };
  const slots = doc ? slotsOf(doc.system) : [];
  return (
    <div className="print-page">
      <div className="row between no-print">
        <a href="#/partite">← {t.title}</a>
        <button className="primary" onClick={() => window.print()}>
          {t.printNow}
        </button>
      </div>
      <header className="print-head">
        <div>
          <h1>{t.sheet}</h1>
          <p>
            {team.name} {match.match?.opponent ? `– ${match.match.opponent}` : ""} · {dayLabel(match.startsAt)} ·{" "}
            {localParts(match.startsAt).time}
          </p>
        </div>
        {doc && <span className="md-chip">{doc.system}</span>}
      </header>
      {doc ? (
        <>
          <h2>{t.starters}</h2>
          <ol>
            {doc.slots.map((id, k) => (
              <li key={k}>
                <span className="muted">{t.slots[slots[k] as keyof typeof t.slots] ?? ""}</span> {id ? name(id) : "—"}
              </li>
            ))}
          </ol>
          <h2>{t.bench}</h2>
          <p>{doc.bench.map(name).join(", ") || "—"}</p>
        </>
      ) : (
        <p className="muted">{t.noLineup}</p>
      )}
    </div>
  );
}

/**
 * The match report (23/11): result, who played and how long, goals, assists and cards, the called-up who did
 * not play, and — when Train has it — the coach's «Com'è andata?» of that week. A print page, as the line-up.
 */
function PrintReport({ team, eventId }: { team: Team; eventId: string }) {
  const [state, setState] = useState<{ match: CalendarEvent; data: MatchData; review: MatchReview | null } | null>(
    null,
  );
  useEffect(() => {
    void core.listEvents(team.id).then(async (events) => {
      const match = events.find((e) => e.id === eventId);
      if (!match) return;
      const monday = mondayOf(localParts(match.startsAt).date);
      const [data, weeks] = await Promise.all([
        loadMatch(team, match),
        core.listTrainWeeks(team.id, monday, monday).catch(() => []),
      ]);
      setState({ match, data, review: weeks[0]?.review ?? null });
    });
  }, [team, eventId]);
  if (!state) return <p className="muted pad">{it.modules.loading}</p>;
  const { match, data, review } = state;
  const report = matchReport({
    players: [...data.players, ...data.guests],
    lineup: data.lineup,
    attendance: data.attendance,
    figures: data.figures,
    called: data.callups.filter((c) => c.response !== "no").map((c) => c.playerId),
  });
  const info = match.match ?? {};
  const score =
    info.goalsFor !== undefined && info.goalsAgainst !== undefined
      ? info.home === false
        ? `${info.goalsAgainst} – ${info.goalsFor}`
        : `${info.goalsFor} – ${info.goalsAgainst}`
      : "– –";
  const [home, away] = info.home === false ? [info.opponent ?? "", team.name] : [team.name, info.opponent ?? ""];
  const r = it.modules.train.review;
  const phases = it.modules.train.model.phases;
  return (
    <div className="print-page match-report">
      <div className="row between no-print">
        <a href="#/partite">← {t.title}</a>
        <button className="primary" onClick={() => window.print()}>
          {t.printNow}
        </button>
      </div>
      <header className="print-head">
        <div>
          <h1>{t.report}</h1>
          <p>
            {dayLabel(match.startsAt)} · {localParts(match.startsAt).time}
            {info.competition ? ` · ${info.competition}` : ""}
            {match.location ? ` · ${match.location}` : ""}
          </p>
        </div>
        {data.lineup && <span className="md-chip">{data.lineup.system}</span>}
      </header>
      <p className="report-score">
        <span>{home}</span> <b>{score}</b> <span>{away}</span>
      </p>
      {report.rows.length ? (
        <table className="list report-table">
          <thead>
            <tr>
              <th />
              <th>{t.player}</th>
              <th />
              <th>{t.minutes}</th>
              <th>{t.goals}</th>
              <th>{t.assists}</th>
              <th>{t.yellow}</th>
              <th>{t.red}</th>
            </tr>
          </thead>
          <tbody>
            {report.rows.map((x) => (
              <tr key={x.player.id}>
                <td className="num">{x.player.number ?? ""}</td>
                <td>
                  {playerName(x.player)}
                  {data.lineup?.captain === x.player.id ? ` (${t.captainShort})` : ""}
                </td>
                <td className="muted">{x.started ? t.startedShort : t.subShort}</td>
                <td className="num">{x.minutes ?? "—"}</td>
                <td className="num">{x.goals || ""}</td>
                <td className="num">{x.assists || ""}</td>
                <td className="num">{x.yellow || ""}</td>
                <td className="num">{x.red ? "●" : ""}</td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr>
              <td />
              <td>{t.reportPlayed(report.totals.played)}</td>
              <td />
              <td />
              <td className="num">{report.totals.goals || ""}</td>
              <td className="num">{report.totals.assists || ""}</td>
              <td className="num">{report.totals.yellow || ""}</td>
              <td className="num">{report.totals.red || ""}</td>
            </tr>
          </tfoot>
        </table>
      ) : (
        <p className="muted">{t.reportEmpty}</p>
      )}
      {report.unused.length > 0 && (
        <p>
          <b>{t.reportUnused}:</b> {report.unused.map((p) => playerName(p)).join(", ")}
        </p>
      )}
      {review && (
        <section className="stack tight">
          <h2>{r.title}</h2>
          {review.idea && (
            <p>
              <b>{r.ideaWorked}</b> {r.ideaOutcomes[review.idea]}
              {review.ideaNote ? ` — ${review.ideaNote}` : ""}
            </p>
          )}
          {Object.entries(review.phases).some(([, v]) => v?.vote) && (
            <p>
              {Object.entries(review.phases)
                .filter(([, v]) => v?.vote)
                .map(([k, v]) => `${phases[k as keyof typeof phases] ?? k} ${v!.vote}/5`)
                .join(" · ")}
            </p>
          )}
          {review.worked && (
            <p>
              <b>{r.worked}:</b> {review.worked}
            </p>
          )}
          {review.failed && (
            <p>
              <b>{r.failed}:</b> {review.failed}
            </p>
          )}
          {review.goals && (
            <p>
              <b>{r.goals}:</b> {review.goals}
            </p>
          )}
          {review.notes && (
            <p>
              <b>{r.notes}:</b> {review.notes}
            </p>
          )}
        </section>
      )}
    </div>
  );
}

/** Extra players of one match: name and role, called up by definition; they never enter the roster or the minutes. */
function MatchGuests({
  match,
  guests,
  canEdit,
  onChange,
}: {
  match: CalendarEvent;
  guests: Player[];
  canEdit: boolean;
  onChange: () => void;
}) {
  const [name, setName] = useState("");
  const [position, setPosition] = useState("");
  const [error, setError] = useState("");
  return (
    <section className="stack tight match-guests" aria-label={t.guests}>
      <h3>{t.guests}</h3>
      <p className="muted small">{t.guestsHint}</p>
      {guests.length > 0 && (
        <ul className="plain-list">
          {guests.map((g) => (
            <li key={g.id}>
              <span>
                <b>{g.lastName}</b>
                {g.positions.length > 0 && <span className="muted"> · {g.positions.join(", ")}</span>}
              </span>
              {canEdit && (
                <button
                  className="ghost danger small"
                  aria-label={t.removeGuest(g.lastName)}
                  onClick={async () => {
                    try {
                      await core.removeGuest(g.id);
                      onChange();
                    } catch (e) {
                      setError((e as Error).message);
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
      {canEdit && (
        <form
          className="row wrap"
          onSubmit={async (e) => {
            e.preventDefault();
            setError("");
            try {
              await core.addGuest(match.id, { name, positions: position ? [position] : [] });
              setName("");
              setPosition("");
              onChange();
            } catch (err) {
              setError((err as Error).message);
            }
          }}
        >
          <label className="field">
            <span>{t.guestName}</span>
            <input
              value={name}
              maxLength={80}
              required
              placeholder={t.guestNameHint}
              onChange={(e) => setName(e.target.value)}
            />
          </label>
          <label className="field">
            <span>{t.guestPosition}</span>
            <select value={position} onChange={(e) => setPosition(e.target.value)}>
              <option value="">—</option>
              {ALL_POSITIONS.map((x) => (
                <option key={x} value={x}>
                  {x}
                </option>
              ))}
            </select>
          </label>
          <button type="submit" className="align-end">
            + {t.addGuest}
          </button>
        </form>
      )}
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
    </section>
  );
}

const STEPS = ["callup", "lineup", "plan", "result"] as const;

function countdown(match: CalendarEvent, now: string): string {
  const day = localParts(match.startsAt).date;
  if (day < now) return t.played;
  const days = Math.round((Date.parse(`${day}T12:00:00Z`) - Date.parse(`${now}T12:00:00Z`)) / 86_400_000);
  return it.home.inDays(days);
}

/** Where each of the four steps of a match stands, in a line. */
function stepState(step: Tab, match: CalendarEvent, data: MatchData): { text: string; done: boolean } {
  if (step === "callup") {
    const called = data.callups.length;
    return called
      ? { text: t.stepCalled(called, data.callups.filter((c) => c.response === "yes").length), done: true }
      : { text: t.stepTodo, done: false };
  }
  if (step === "lineup") {
    const l = data.lineup;
    return l
      ? { text: t.stepLineup(l.system, l.slots.filter(Boolean).length, l.bench.length), done: true }
      : { text: t.stepTodo, done: false };
  }
  if (step === "plan")
    return data.planReady ? { text: t.stepPlanReady, done: true } : { text: t.stepPlanTodo, done: false };
  const m = match.match;
  return m?.goalsFor !== undefined && m.goalsAgainst !== undefined
    ? { text: `${m.goalsFor}–${m.goalsAgainst}`, done: true }
    : { text: t.stepAfter, done: false };
}

export default function SquadPage() {
  const { team, loading } = useTeam();
  const right = useEntitlement("squad");
  const canEdit = right.active;
  const [matches, setMatches] = useState<CalendarEvent[] | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  const [tab, setTab] = useState<Tab>("callup");
  const [data, setData] = useState<MatchData | null>(null);
  const [past, setPast] = useState(false);
  const [closed, setClosed] = useState(false);
  const [version, setVersion] = useState(0);
  const [error, setError] = useState("");
  // Tabs of Squad in the suite bar: matches, league table, suspensions.
  const [hash, setHash] = useState(location.hash);
  useEffect(() => {
    const on = () => setHash(location.hash);
    addEventListener("hashchange", on);
    return () => removeEventListener("hashchange", on);
  }, []);
  const sub = /^#\/partite\/(classifica|squalifiche)/.exec(hash)?.[1] ?? null;
  const reload = useCallback(async () => {
    if (!team) return;
    try {
      setMatches((await core.listEvents(team.id)).filter((e) => e.kind === "match"));
    } catch (e) {
      setError((e as Error).message);
    }
  }, [team]);
  useEffect(() => {
    void reload();
  }, [reload]);
  // The page opens on the next match: preparing it is what Squad is for.
  const upcoming = (matches ?? [])
    .filter((m) => localParts(m.startsAt).date >= today())
    .sort((a, b) => a.startsAt.localeCompare(b.startsAt))[0];
  const openId = open ?? (closed ? null : (upcoming?.id ?? null));
  const match = matches?.find((m) => m.id === openId) ?? null;
  const loadOpen = useCallback(async () => {
    if (team && match) setData(await loadMatch(team, match));
  }, [team, match]);
  useEffect(() => {
    setData(null);
    void loadOpen();
  }, [loadOpen]);
  const report = /^#\/partite\/report\/([\w-]+)/.exec(location.hash)?.[1];
  if (report && team) return <PrintReport team={team} eventId={report} />;
  const print = /^#\/partite\/stampa\/([\w-]+)/.exec(location.hash)?.[1];
  if (print && team) return <PrintLineup team={team} eventId={print} />;
  const now = today();
  const shown = (matches ?? [])
    .filter((m) => past || localParts(m.startsAt).date >= now)
    .sort((a, b) => (past ? b.startsAt.localeCompare(a.startsAt) : a.startsAt.localeCompare(b.startsAt)));
  const saved = () => {
    void loadOpen();
    void reload();
    setVersion((v) => v + 1);
  };
  return (
    <div className="home">
      <SuiteNav current="squad" />
      <header className="top">
        <div className="stack tight">
          {team && <div className="eyebrow">{t.eyebrow(team.name)}</div>}
          <h1 className="team-name">
            {sub === "classifica" ? it.nav.squad.standings : sub === "squalifiche" ? it.nav.squad.suspensions : t.title}
          </h1>
        </div>
        {team && !sub && (
          <a className="button ghost" href="#/squadra/calendario">
            {t.toCalendar}
          </a>
        )}
      </header>
      {loading ? (
        <p className="muted pad">{it.modules.loading}</p>
      ) : !team ? (
        <section className="panel stack narrow">
          <p>{t.noTeam}</p>
          <a href="#/squadra">{it.modules.train.toTeam}</a>
        </section>
      ) : (
        <>
          {error && (
            <p className="error" role="alert">
              {error}
            </p>
          )}
          {sub === "classifica" ? (
            <Standings team={team} canEdit={canEdit} />
          ) : sub === "squalifiche" ? (
            <Suspensions team={team} canEdit={canEdit} version={version} />
          ) : (
            <>
              {match && (
                <>
                  <div className="match-hero">
                    <div>
                      <div className="vs">
                        {team.name} <em>{match.match?.home === false ? t.away : t.home}</em>{" "}
                        {match.match?.opponent ?? t.match}
                      </div>
                      <div className="muted">
                        {dayLabel(match.startsAt)} · {localParts(match.startsAt).time}
                        {match.match?.competition ? ` · ${match.match.competition}` : ""}
                      </div>
                    </div>
                    <div className="count">
                      <b>{countdown(match, now)}</b>
                      <button
                        className="ghost small"
                        onClick={() => {
                          setOpen(null);
                          setClosed(true);
                        }}
                      >
                        {it.modules.train.close}
                      </button>
                    </div>
                  </div>
                  <div className="steps" role="tablist" aria-label={t.stepsLabel}>
                    {STEPS.map((x, k) => {
                      const s = data ? stepState(x, match, data) : null;
                      return (
                        <button
                          key={x}
                          role="tab"
                          aria-selected={tab === x}
                          className={`step${tab === x ? " on" : ""}${s?.done ? " done" : ""}`}
                          onClick={() => {
                            setTab(x);
                            void loadOpen();
                          }}
                        >
                          <b>
                            {k + 1} · {t.tabs[x]}
                          </b>
                          <span className="state">{s?.text ?? "…"}</span>
                        </button>
                      );
                    })}
                  </div>
                  <section className="panel stack" aria-label={t.match}>
                    {!data ? (
                      <p className="muted">{it.modules.loading}</p>
                    ) : tab === "callup" ? (
                      <Callups key={match.id} match={match} data={data} canEdit={canEdit} onSaved={saved} />
                    ) : tab === "lineup" ? (
                      <Lineup key={match.id} match={match} data={data} canEdit={canEdit} onSaved={saved} />
                    ) : tab === "plan" ? (
                      <MatchPlanTab
                        key={match.id}
                        team={team}
                        match={match}
                        players={[...data.players, ...data.guests]}
                        lineup={data.lineup}
                        canEdit={canEdit}
                      />
                    ) : (
                      <Result key={match.id} match={match} data={data} canEdit={canEdit} onSaved={saved} />
                    )}
                  </section>
                </>
              )}
              <section className="panel stack" aria-label={t.matches}>
                <div className="row between">
                  <h2>{t.matches}</h2>
                  <label className="check">
                    <input type="checkbox" checked={past} onChange={(e) => setPast(e.target.checked)} />
                    {t.showPast}
                  </label>
                </div>
                {!shown.length && (
                  <p className="muted">
                    {t.noMatches} <a href="#/squadra/calendario">{t.toCalendar}</a>
                  </p>
                )}
                <ul className="library">
                  {shown.map((m) => (
                    <li key={m.id}>
                      <button
                        className={`library-item${m.id === openId ? " on" : ""}`}
                        onClick={() => {
                          setOpen(m.id);
                          scrollTo({ top: 0, behavior: "smooth" });
                        }}
                      >
                        <span className="stack tight">
                          <b>
                            {m.match?.opponent ? t.vs(m.match.opponent, m.match.home !== false) : t.match}
                            {m.match?.goalsFor !== undefined &&
                              m.match.goalsAgainst !== undefined &&
                              ` · ${m.match.goalsFor}–${m.match.goalsAgainst}`}
                          </b>
                          <span className="muted">
                            {dayLabel(m.startsAt)} · {localParts(m.startsAt).time}
                            {m.match?.competition ? ` · ${m.match.competition}` : ""}
                          </span>
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              </section>
            </>
          )}
        </>
      )}
    </div>
  );
}
