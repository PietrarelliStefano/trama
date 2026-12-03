/**
 * Calendario: trainings and matches of the team, and the attendance of each one (status, RPE,
 * minutes for matches). From today on by default; past events on request.
 */
import {
  DataTable,
  DateField,
  monthDays,
  MonthGrid,
  Segmented,
  Select,
  TimeField,
  useConfirm,
  type MonthEntry,
} from "@trama/ui";
import type {
  Attendance,
  AttendanceStatus,
  CalendarEvent,
  EventInput,
  EventKind,
  Player,
  Team,
} from "@trama/core-data";
import { parseIcs, planIcsImport, playerName, type IcsPlan } from "@trama/core-data";
import { track } from "../telemetry/telemetry";
import { useCallback, useEffect, useRef, useState } from "react";
import { it } from "../it";
import { core } from "../store";
import { dayLabel, localIso, localParts, today } from "./dates";

const KINDS: EventKind[] = ["training", "match", "other"];
const STATUSES: AttendanceStatus[] = ["present", "late", "excused", "absent", "injured"];

const titleOf = (e: CalendarEvent) =>
  e.title ||
  (e.kind === "match" && e.match?.opponent
    ? `${it.calendar.kinds.match} ${it.calendar.vs(e.match.opponent, e.match.home !== false)}`
    : it.calendar.kinds[e.kind]);

function EventDialog({ onSave, onClose }: { onSave: (e: EventInput) => Promise<void>; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const [kind, setKind] = useState<EventKind>("training");
  const [date, setDate] = useState(today());
  const [time, setTime] = useState("18:00");
  const [duration, setDuration] = useState("90");
  const [opponent, setOpponent] = useState("");
  const [home, setHome] = useState(true);
  const [competition, setCompetition] = useState("");
  const [title, setTitle] = useState("");
  const [location, setLocation] = useState("");
  const [error, setError] = useState("");
  useEffect(() => {
    ref.current?.showModal();
  }, []);
  return (
    <dialog ref={ref} onClose={onClose} aria-labelledby="event-title">
      <form
        className="stack"
        onSubmit={async (e) => {
          e.preventDefault();
          setError("");
          try {
            await onSave({
              kind,
              startsAt: localIso(date, time),
              durationMin: duration ? Number(duration) : null,
              title,
              location,
              match:
                kind === "match"
                  ? {
                      home,
                      ...(opponent.trim() ? { opponent: opponent.trim() } : {}),
                      ...(competition.trim() ? { competition: competition.trim() } : {}),
                    }
                  : null,
            });
            ref.current?.close();
          } catch (err) {
            setError((err as Error).message);
          }
        }}
      >
        <h2 id="event-title">{it.calendar.add}</h2>
        <div className="radio" role="radiogroup" aria-label={it.calendar.kind}>
          {KINDS.map((k) => (
            <label key={k}>
              <input type="radio" name="kind" checked={kind === k} onChange={() => setKind(k)} />
              {it.calendar.kinds[k]}
            </label>
          ))}
        </div>
        <div className="row">
          <label className="field grow">
            <span>{it.calendar.date}</span>
            <DateField required value={date} onChange={setDate} />
          </label>
          <label className="field">
            <span>{it.calendar.time}</span>
            <TimeField required value={time} onChange={setTime} />
          </label>
          <label className="field small">
            <span>{it.calendar.duration}</span>
            <input
              inputMode="numeric"
              value={duration}
              onChange={(e) => setDuration(e.target.value.replace(/\D/g, ""))}
            />
          </label>
        </div>
        {kind === "match" && (
          <div className="row">
            <label className="field grow">
              <span>{it.calendar.opponent}</span>
              <input value={opponent} onChange={(e) => setOpponent(e.target.value)} />
            </label>
            <label className="field grow">
              <span>{it.calendar.competition}</span>
              <input value={competition} onChange={(e) => setCompetition(e.target.value)} />
            </label>
            <label className="check">
              <input type="checkbox" checked={home} onChange={(e) => setHome(e.target.checked)} />
              {it.calendar.home}
            </label>
          </div>
        )}
        <div className="row">
          <label className="field grow">
            <span>{it.calendar.title}</span>
            <input value={title} onChange={(e) => setTitle(e.target.value)} />
          </label>
          <label className="field grow">
            <span>{it.calendar.location}</span>
            <input value={location} onChange={(e) => setLocation(e.target.value)} />
          </label>
        </div>
        {error && (
          <p className="error" role="alert">
            {error}
          </p>
        )}
        <div className="row end">
          <button type="button" onClick={() => ref.current?.close()}>
            {it.cancel}
          </button>
          <button type="submit" className="primary">
            {it.calendar.save}
          </button>
        </div>
      </form>
    </dialog>
  );
}

type Row = { status: AttendanceStatus | ""; rpe: string; minutes: string; fromPlayer?: string };

/**
 * Attendance, RPE and minutes of one event. Also inside Train's session (`embedded`): same data, no frame of its own
 * (docs/ARCHITETTURA.md §4.1).
 */
export function AttendancePanel({
  event,
  players,
  onClose,
  onSaved,
  embedded = false,
  unavailable,
}: {
  event: CalendarEvent;
  players: Player[];
  onClose?: () => void;
  onSaved?: () => void;
  embedded?: boolean;
  /**
   * Who is out that day (injured, ill…): with nothing saved yet the list starts filled in, as in TrainMind —
   * everyone else present, the injured as injured, the others excused. The coach checks and saves.
   */
  unavailable?: ReadonlyMap<string, string>;
}) {
  const [rows, setRows] = useState<Record<string, Row>>({});
  const [info, setInfo] = useState("");
  const [error, setError] = useState("");
  const [prefilled, setPrefilled] = useState(false);
  // One RPE for the whole group (TrainMind's single number): given to those present without their own.
  const [teamRpe, setTeamRpe] = useState("");
  const match = event.kind === "match";

  useEffect(() => {
    core
      .listAttendance(event.id)
      .then((list: Attendance[]) => {
        if (!list.length && unavailable && !match) {
          setPrefilled(true);
          setRows(
            Object.fromEntries(
              players.map((p) => {
                const why = unavailable.get(p.id);
                const status: AttendanceStatus = !why ? "present" : why === "injured" ? "injured" : "excused";
                return [p.id, { status, rpe: "", minutes: "" }];
              }),
            ),
          );
          return;
        }
        setPrefilled(false);
        setRows(
          Object.fromEntries(
            list.map((a) => [
              a.playerId,
              {
                status: a.status,
                rpe: a.rpe?.toString() ?? "",
                minutes: a.minutes?.toString() ?? "",
                // The RPE the player wrote in their app: marked until the staff changes it.
                ...(a.rpeSource === "player" && a.rpe != null ? { fromPlayer: a.rpe.toString() } : {}),
              },
            ]),
          ),
        );
      })
      .catch((e: Error) => setError(e.message));
    // The squad and who is out are read once per event: a later change must not overwrite what the coach set.
  }, [event.id, players.length, unavailable]);

  const set = (id: string, patch: Partial<Row>) =>
    setRows((r) => ({ ...r, [id]: { status: "", rpe: "", minutes: "", ...r[id], ...patch } }));
  const present = Object.values(rows).filter((r) => r.status === "present" || r.status === "late").length;

  return (
    <section
      className={embedded ? "stack" : "panel stack"}
      aria-label={embedded ? it.calendar.attendance : it.calendar.attendanceOf(titleOf(event))}
    >
      <div className="row between">
        {embedded ? <h3>{it.calendar.attendanceRpe}</h3> : <h2>{it.calendar.attendanceOf(titleOf(event))}</h2>}
        {onClose && (
          <button className="ghost" onClick={onClose}>
            {it.calendar.close}
          </button>
        )}
      </div>
      {!players.length ? (
        <p className="muted">{it.calendar.noPlayers}</p>
      ) : (
        <>
          <div className="row between">
            <span className="muted">{it.calendar.summary(present, players.length)}</span>
            <div className="row tight">
              {!match && (
                <label className="field inline">
                  <span>{it.calendar.teamRpe}</span>
                  <input
                    className="tiny"
                    inputMode="numeric"
                    aria-label={it.calendar.teamRpe}
                    title={it.calendar.teamRpeHint}
                    value={teamRpe}
                    onChange={(e) => setTeamRpe(e.target.value.replace(/\D/g, "").slice(0, 2))}
                  />
                </label>
              )}
              <button onClick={() => players.forEach((p) => !rows[p.id]?.status && set(p.id, { status: "present" }))}>
                {it.calendar.allPresent}
              </button>
            </div>
          </div>
          {prefilled && <p className="muted small">{it.calendar.prefilled}</p>}
          <DataTable
            label={it.calendar.attendance}
            rows={players}
            rowKey={(p) => p.id}
            columns={[
              { key: "number", header: it.calendar.number, numeric: true, cell: (p) => p.number ?? "" },
              { key: "player", header: it.calendar.player, primary: true, cell: (p) => playerName(p) },
              {
                key: "status",
                header: it.calendar.attendance,
                cell: (p) => (
                  <Select
                    aria-label={`${it.calendar.attendance}: ${playerName(p)}`}
                    value={rows[p.id]?.status ?? ""}
                    onChange={(e) => set(p.id, { status: e.target.value as AttendanceStatus | "" })}
                  >
                    <option value="">—</option>
                    {STATUSES.map((s) => (
                      <option key={s} value={s}>
                        {it.calendar.statuses[s]}
                      </option>
                    ))}
                  </Select>
                ),
              },
              {
                key: "rpe",
                header: it.calendar.rpe,
                cell: (p) => (
                  <span className="row tight">
                    <input
                      className="tiny"
                      inputMode="numeric"
                      aria-label={`${it.calendar.rpe}: ${playerName(p)}`}
                      placeholder={it.calendar.rpe}
                      value={rows[p.id]?.rpe ?? ""}
                      onChange={(e) => set(p.id, { rpe: e.target.value.replace(/\D/g, "").slice(0, 2) })}
                    />
                    {rows[p.id]?.fromPlayer && rows[p.id]?.fromPlayer === rows[p.id]?.rpe && (
                      <span className="muted">{it.calendar.rpeFromPlayer}</span>
                    )}
                  </span>
                ),
              },
              ...(match
                ? [
                    {
                      key: "minutes",
                      header: it.calendar.minutes,
                      cell: (p: Player) => (
                        <input
                          className="tiny"
                          inputMode="numeric"
                          aria-label={`${it.calendar.minutes}: ${playerName(p)}`}
                          placeholder={it.calendar.minutes}
                          value={rows[p.id]?.minutes ?? ""}
                          onChange={(e) => set(p.id, { minutes: e.target.value.replace(/\D/g, "").slice(0, 3) })}
                        />
                      ),
                    },
                  ]
                : []),
            ]}
          />
          {error && (
            <p className="error" role="alert">
              {error}
            </p>
          )}
          {info && (
            <p className="notice" role="status">
              {info}
            </p>
          )}
          <div className="row end">
            <button
              className="primary"
              onClick={async () => {
                setError("");
                setInfo("");
                try {
                  const entries = Object.entries(rows)
                    .filter(([, r]) => r.status)
                    .map(([playerId, r]) => ({
                      playerId,
                      status: r.status as AttendanceStatus,
                      rpe: r.rpe
                        ? Number(r.rpe)
                        : teamRpe && (r.status === "present" || r.status === "late")
                          ? Number(teamRpe)
                          : null,
                      minutes: r.minutes ? Number(r.minutes) : null,
                    }));
                  await core.setAttendance(event.id, entries);
                  // What was saved is what the table shows (the team RPE now on each row).
                  setRows(
                    Object.fromEntries(
                      entries.map((e) => [
                        e.playerId,
                        { status: e.status, rpe: e.rpe?.toString() ?? "", minutes: e.minutes?.toString() ?? "" },
                      ]),
                    ),
                  );
                  setTeamRpe("");
                  setPrefilled(false);
                  setInfo(it.calendar.savedAttendance);
                  onSaved?.();
                } catch (e) {
                  setError((e as Error).message);
                }
              }}
            >
              {it.calendar.saveAttendance}
            </button>
          </div>
        </>
      )}
    </section>
  );
}

/** «Importa da iCal»: the league's or the club's .ics file, previewed, then created or updated (same uid = same event). */
function IcsImport({ team, onDone }: { team: Team; onDone: () => void }) {
  const [plan, setPlan] = useState<IcsPlan | null>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  const [error, setError] = useState("");
  return (
    <div className="stack tight ics-import">
      <label className="button ghost small">
        {it.calendar.icsImport}
        <input
          type="file"
          accept=".ics,text/calendar"
          onChange={async (e) => {
            const file = e.target.files?.[0];
            e.target.value = "";
            if (!file) return;
            setError("");
            setMsg("");
            try {
              const events = parseIcs(await file.text());
              setPlan(planIcsImport(events, await core.listEvents(team.id), [team.name]));
            } catch {
              setError(it.calendar.icsBad);
            }
          }}
        />
      </label>
      {plan && (
        <div className="notice stack tight">
          <span>{it.calendar.icsPlan(plan.matches, plan.trainings, plan.others, plan.update.length)}</span>
          <div className="row">
            <button
              className="primary small"
              disabled={busy}
              onClick={async () => {
                setBusy(true);
                setError("");
                try {
                  for (const input of plan.create) await core.createEvent(team.id, input);
                  for (const u of plan.update) await core.updateEvent(u.id, u.input);
                  track("import.done", { source: "ical" });
                  setMsg(it.calendar.icsDone(plan.create.length, plan.update.length));
                  setPlan(null);
                  onDone();
                } catch (err) {
                  setError((err as Error).message);
                } finally {
                  setBusy(false);
                }
              }}
            >
              {it.calendar.icsGo}
            </button>
            <button className="ghost small" onClick={() => setPlan(null)}>
              {it.calendar.close}
            </button>
          </div>
        </div>
      )}
      {msg && (
        <p className="notice" role="status">
          {msg}
        </p>
      )}
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}

export function Calendar({ team }: { team: Team }) {
  const [askConfirm, confirmDialog] = useConfirm();
  const [events, setEvents] = useState<CalendarEvent[] | null>(null);
  const [players, setPlayers] = useState<Player[]>([]);
  const [past, setPast] = useState(false);
  const [adding, setAdding] = useState(false);
  const [open, setOpen] = useState<CalendarEvent | null>(null);
  const [error, setError] = useState("");
  // «Elenco» from today on (or everything), «Mese» a month at a time with the events of the day chosen.
  const [view, setView] = useState<"list" | "month">("list");
  const [month, setMonth] = useState(today().slice(0, 7));
  const [day, setDay] = useState<string | null>(today());

  const reload = useCallback(() => {
    const days = monthDays(month);
    const range: [(string | undefined)?, string?] =
      view === "month"
        ? [localIso(days[0]!, "00:00"), localIso(days.at(-1)!, "23:59")]
        : [past ? undefined : localIso(today(), "00:00")];
    return Promise.all([core.listEvents(team.id, ...range), core.listPlayers(team.id)])
      .then(([e, p]) => {
        setEvents(e);
        setPlayers(p);
      })
      .catch((e: Error) => setError(e.message));
  }, [team.id, past, view, month]);
  useEffect(() => {
    void reload();
  }, [reload]);

  const byDay: Record<string, MonthEntry[]> = {};
  for (const e of events ?? [])
    (byDay[localParts(e.startsAt).date] ??= []).push({
      label: `${localParts(e.startsAt).time} ${titleOf(e)}`,
      tone: e.kind,
    });
  const shown =
    view === "month" ? (events ?? []).filter((e) => day && localParts(e.startsAt).date === day) : (events ?? []);

  return (
    <section className="panel stack">
      <div className="row between">
        <div className="row">
          <Segmented
            label={it.calendar.view}
            value={view}
            onChange={(v) => {
              setView(v);
              setOpen(null);
            }}
            options={[
              { value: "list", label: it.calendar.list },
              { value: "month", label: it.calendar.month },
            ]}
          />
          {view === "list" && (
            <label className="check">
              <input type="checkbox" checked={past} onChange={(e) => setPast(e.target.checked)} />
              {it.calendar.past}
            </label>
          )}
        </div>
        <div className="row">
          <IcsImport team={team} onDone={() => void reload()} />
          <button className="primary" onClick={() => setAdding(true)}>
            {it.calendar.add}
          </button>
        </div>
      </div>
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      {view === "month" && (
        <MonthGrid
          month={month}
          entries={byDay}
          selected={day}
          today={today()}
          onMonth={(m) => {
            setMonth(m);
            setDay(null);
            setOpen(null);
          }}
          onSelect={(d) => {
            setDay(d);
            setOpen(null);
          }}
        />
      )}
      {view === "month" && day && <h3>{dayLabel(localIso(day, "12:00"))}</h3>}
      {events && !shown.length && (
        <p className="muted">
          {view === "month" ? (day ? it.calendar.emptyDay : it.calendar.pickDay) : it.calendar.empty}
        </p>
      )}
      {shown.length > 0 && (
        <ul className="events">
          {shown.map((e) => (
            <li key={e.id} className={`event ${e.kind}${open?.id === e.id ? " on" : ""}`}>
              <button className="event-main" onClick={() => setOpen(open?.id === e.id ? null : e)}>
                <span className="event-day">{dayLabel(e.startsAt)}</span>
                <span className="event-time">{localParts(e.startsAt).time}</span>
                <span className="event-title">{titleOf(e)}</span>
                {e.location && <span className="muted">{e.location}</span>}
              </button>
              <button
                className="ghost danger"
                aria-label={`${it.calendar.remove}: ${titleOf(e)}`}
                onClick={async () => {
                  if (!(await askConfirm(it.calendar.confirmRemove, { action: it.ui.remove, danger: true }))) return;
                  try {
                    await core.deleteEvent(e.id);
                    if (open?.id === e.id) setOpen(null);
                    await reload();
                  } catch (err) {
                    setError((err as Error).message);
                  }
                }}
              >
                {it.calendar.remove}
              </button>
            </li>
          ))}
        </ul>
      )}
      {open && <AttendancePanel key={open.id} event={open} players={players} onClose={() => setOpen(null)} />}
      {adding && (
        <EventDialog
          onClose={() => setAdding(false)}
          onSave={async (input) => {
            await core.createEvent(team.id, input);
            await reload();
          }}
        />
      )}
      {confirmDialog}
    </section>
  );
}
