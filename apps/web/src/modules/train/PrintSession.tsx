/**
 * Print page of a session for the pitch (block 6): A4, team and day, MD, focus, duration and planned RPE,
 * each exercise with its drawing, texts and coaching points, the teams of the day. Never wellness, loads
 * or notes on players. Opened from the session (`#/settimana/stampa/<event id>`), printed with the browser
 * or downloaded as PDF (full sheet or field version, as in TrainMind: `pdf.ts`).
 */
import type { CalendarEvent, Player, SessionGuest, Team, TrainSession, TrainWeek } from "@trama/core-data";
import { playerName } from "@trama/core-data";
import { mondayOf, readSessionDoc, type Exercise, type TrainProfile } from "@trama/method";
import { useEffect, useMemo, useState } from "react";
import { it } from "../../it";
import { core } from "../../store";
import { trackOnce } from "../../telemetry/telemetry";
import { dayLabel, localParts } from "../../team/dates";
import { boardSvg, drawingPng, exerciseBoard, exerciseText, stepsOf } from "./exercises";
import type { PdfSession } from "./pdf";
import { Chip } from "@trama/ui";

const t = it.modules.train;
const s = it.modules.train.sessionEdit;

export function PrintSession({ team, eventId }: { team: Team; eventId: string }) {
  const [data, setData] = useState<{
    event: CalendarEvent;
    session: TrainSession | null;
    players: Player[];
    guests: SessionGuest[];
    week: TrainWeek | null;
    match: CalendarEvent | null;
    present: number | null;
    spaces?: TrainProfile["spaces"];
  } | null>(null);
  const [error, setError] = useState("");
  const [making, setMaking] = useState<"full" | "field" | null>(null);
  // Opening the print page of a session counts as printing it (docs/BETA_ADMIN.md §5).
  useEffect(() => trackOnce("session.printed", eventId), [eventId]);
  useEffect(() => {
    void (async () => {
      const events = await core.listEvents(team.id);
      const event = events.find((e) => e.id === eventId);
      if (!event) throw new Error(s.notFound);
      const day = localParts(event.startsAt).date;
      const monday = mondayOf(day);
      const [sessions, players, guests, weeks, attendance, profile] = await Promise.all([
        core.listSessions([eventId]),
        core.listPlayers(team.id),
        core.listGuests([eventId]).catch(() => []),
        core.listTrainWeeks(team.id, monday, monday).catch(() => []),
        core.listAttendance(eventId).catch(() => []),
        core.getTrainProfile(team.id).catch(() => null),
      ]);
      // The next match from the session's day (the one the week prepares).
      const match =
        events
          .filter((e) => e.kind === "match" && localParts(e.startsAt).date >= day)
          .sort((a, b) => a.startsAt.localeCompare(b.startsAt))[0] ?? null;
      const here = attendance.filter((a) => a.status === "present" || a.status === "late").length;
      setData({
        event,
        session: sessions[0] ?? null,
        players,
        guests,
        week: weeks[0] ?? null,
        match,
        present: here ? here + guests.length : null,
        ...(profile ? { spaces: profile.spaces } : {}),
      });
    })().catch((e: Error) => setError(e.message));
  }, [team.id, eventId]);
  const doc = readSessionDoc(data?.session?.doc);
  const drawings = useMemo(() => {
    const out = new Map<Exercise, string | null>();
    for (const g of doc?.groups ?? [])
      for (const e of g.items) {
        const b = exerciseBoard(e);
        out.set(e, b ? boardSvg(b, e.name) : null);
      }
    return out;
  }, [doc]);
  if (error) return <p className="error pad">{error}</p>;
  if (!data) return <p className="muted pad">{it.modules.loading}</p>;
  const { event, session, players } = data;
  const name = (id: string) => {
    const p = players.find((x) => x.id === id);
    return p ? playerName(p) : (data.guests.find((g) => g.id === id)?.name ?? "—");
  };
  const download = async (mode: "full" | "field") => {
    setMaking(mode);
    setError("");
    try {
      const day = localParts(event.startsAt).date;
      const plan = data.week?.plan;
      const input: PdfSession = {
        title: event.title ?? t.session,
        team: team.name,
        day: dayLabel(event.startsAt),
        time: localParts(event.startsAt).time,
        md: session?.md ?? "",
        minutes: event.durationMin ?? (doc?.groups[0]?.items ?? []).reduce((a, e) => a + (e.minutes || 0), 0),
        plannedRpe: session?.plannedRpe ?? null,
        focus: session?.focus ?? "",
        weekGoal: plan?.goal ?? "",
        match: data.match?.match?.opponent
          ? it.modules.train.pdf.matchLine(
              dayLabel(data.match.startsAt),
              data.match.match.opponent,
              plan?.matchSystem ?? "",
            )
          : "",
        groups: (doc?.groups ?? []).map((g) => ({ name: g.name, items: g.items })),
        teams: (doc?.teams ?? []).map((tm, k) => ({
          name: s.teamName(k),
          goalkeepers: tm.goalkeepers.map(name),
          a: tm.sub.A.map(name),
          b: tm.sub.B.map(name),
        })),
        notes: doc?.notes ?? "",
        present: data.present,
        ...(data.spaces ? { spaces: data.spaces } : {}),
      };
      // Loaded on request: jsPDF stays out of the app's first download and of the offline cache (C6).
      const { pdfFileName, sessionPdf } = await import("./pdf");
      const blob = await sessionPdf(input, mode, (e) => drawingPng(e));
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = pdfFileName(day, session?.md ?? "", mode);
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    } catch (e) {
      setError(it.modules.train.pdf.error((e as Error).message));
    } finally {
      setMaking(null);
    }
  };
  const main = doc?.groups[0];
  const total = (main?.items ?? []).reduce((a, e) => a + (e.minutes || 0), 0);
  return (
    <div className="print-page">
      <div className="row between no-print">
        <a href="#/settimana">← {t.title}</a>
        <div className="row">
          <button disabled={making !== null} onClick={() => void download("full")}>
            {making === "full" ? it.modules.train.pdf.preparing : it.modules.train.pdf.download}
          </button>
          <button disabled={making !== null} onClick={() => void download("field")}>
            {making === "field" ? it.modules.train.pdf.preparing : it.modules.train.pdf.field}
          </button>
          <button className="primary" onClick={() => window.print()}>
            {s.printNow}
          </button>
        </div>
      </div>
      <header className="print-head">
        <div>
          <h1>{event.title ?? t.session}</h1>
          <p>
            {team.name} · {dayLabel(event.startsAt)} · {localParts(event.startsAt).time}
            {event.location ? ` · ${event.location}` : ""}
          </p>
        </div>
        <div className="print-facts">
          {session?.md && <Chip>{session.md}</Chip>}
          <span>{t.minutes(event.durationMin ?? total)}</span>
          {session?.plannedRpe && (
            <span>
              {t.plannedRpe} {session.plannedRpe}
            </span>
          )}
        </div>
      </header>
      {session?.focus && (
        <p>
          <b>{t.focus}:</b> {session.focus}
        </p>
      )}
      {(doc?.groups ?? []).map((g) => (
        <section key={g.id} className="print-group">
          {(doc?.groups.length ?? 0) > 1 && (
            <h2 className="print-group-head">
              {g.name}
              {Array.isArray(g.playerIds) && g.playerIds.length > 0 && (
                <span className="muted small"> · {g.playerIds.map(name).join(", ")}</span>
              )}
            </h2>
          )}
          {g.items.map((e, k) => (
            <article key={e.id ?? k} className={`print-exercise${drawings.get(e) ? "" : " text-only"}`}>
              {drawings.get(e) && (
                <div className="print-drawing" dangerouslySetInnerHTML={{ __html: drawings.get(e)! }} />
              )}
              <div className="stack tight">
                <h2>
                  {k + 1}. {e.name}
                </h2>
                <p className="muted">
                  {t.phases[e.phase as keyof typeof t.phases] ?? e.phase} · {t.minutes(e.minutes)}
                  {e.space ? ` · ${e.space}` : ""}
                  {e.players ? ` · ${e.players}` : ""}
                </p>
                {e.principle && (
                  <p>
                    <b>{s.principle}:</b> {e.principle}
                  </p>
                )}
                {e.description && <p>{e.description}</p>}
                {e.coaching && (
                  <p>
                    <b>{s.coaching}:</b> {e.coaching}
                  </p>
                )}
                {(
                  [
                    ["constraints", s.constraints],
                    ["setup", s.setup],
                    ["conditional", s.conditional],
                  ] as const
                ).map(([key, label]) =>
                  exerciseText(e[key]) ? (
                    <p key={key}>
                      <b>{label}:</b> {exerciseText(e[key])}
                    </p>
                  ) : null,
                )}
                {stepsOf(e).length > 0 && (
                  <ol className="print-steps">
                    {stepsOf(e).map((st, i) => (
                      <li key={i}>
                        <b>{st.title || s.steps}</b>
                        {st.players ? ` · ${st.players}` : ""}
                        {st.description ? ` — ${st.description}` : ""}
                      </li>
                    ))}
                  </ol>
                )}
              </div>
            </article>
          ))}
        </section>
      ))}
      {doc?.teams && (
        <section className="print-teams">
          <h2>{s.teams}</h2>
          <div className="teams">
            {doc.teams.map((tm, k) => (
              <div key={k} className="team-box">
                <h4>{s.teamName(k)}</h4>
                <p className="small">
                  <b>A</b> {tm.sub.A.map(name).join(", ")}
                </p>
                <p className="small">
                  <b>B</b> {tm.sub.B.map(name).join(", ")}
                </p>
                {tm.goalkeepers.length > 0 && (
                  <p className="small">
                    <b>{s.goalkeepers}</b> {tm.goalkeepers.map(name).join(", ")}
                  </p>
                )}
              </div>
            ))}
          </div>
        </section>
      )}
      {doc?.notes && (
        <p>
          <b>{s.notes}:</b> {doc.notes}
        </p>
      )}
    </div>
  );
}
